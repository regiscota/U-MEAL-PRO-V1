

/* ============================================================
   U-MEAL PRO
   SUPABASE EDGE FUNCTION
   ADMINISTRATION DES UTILISATEURS
   Version 1.2.0

   Supabase Edge Functions + @supabase/server
   Authentification utilisateur obligatoire
   Accès réservé au super administrateur actif
   ============================================================ */

import { withSupabase } from "npm:@supabase/server@1";

/* ============================================================
   1. REPONSES JSON
   ============================================================ */

function jsonResponse(
  data: Record<string, unknown>,
  status = 200,
) {
  return Response.json(data, { status });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({
    success: false,
    error: message,
  }, status);
}

/* ============================================================
   2. VALIDATION
   ============================================================ */

function requiredString(value: unknown, field: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Champ obligatoire : ${field}`);
  }
  return value.trim();
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validGlobalRole(role: unknown): boolean {
  return role === "super_admin" || role === "user";
}

function validMembershipRole(role: unknown): boolean {
  return role === "org_admin" || role === "member";
}

/* ============================================================
   3. PROTECTION DU DERNIER SUPER ADMINISTRATEUR
   ============================================================ */

async function protectLastSuperAdmin(admin: any, userId: string) {
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id, global_role, active")
    .eq("id", userId)
    .maybeSingle();

  if (targetError) throw new Error(targetError.message);

  if (
    !target ||
    target.global_role !== "super_admin" ||
    target.active !== true
  ) return;

  const { count, error } = await admin
    .from("profiles")
    .select("id", { count: "exact", head: true })
    .eq("global_role", "super_admin")
    .eq("active", true);

  if (error) throw new Error(error.message);

  if ((count ?? 0) <= 1) {
    throw new Error(
      "Impossible : cette opération supprimerait ou désactiverait le dernier super administrateur actif.",
    );
  }
}

/* ============================================================
   4. VERIFICATION DE L'ORGANISATION
   ============================================================ */

async function checkOrganization(admin: any, organizationId: string) {
  const { data, error } = await admin
    .from("organizations")
    .select("id")
    .eq("id", organizationId)
    .maybeSingle();

  if (error || !data) {
    throw new Error("Organisation introuvable.");
  }

  return data;
}

/* ============================================================
   5. TRAITEMENT DES ACTIONS ADMINISTRATIVES
   ============================================================ */

async function handleAdminAction(req: Request, ctx: any) {
  if (req.method !== "POST") {
    return errorResponse("Méthode non autorisée.", 405);
  }

  try {
    // Identité vérifiée par withSupabase
    const callerId = ctx.userClaims?.id;

    if (!callerId) {
      return errorResponse("Utilisateur authentifié introuvable.", 401);
    }

    // Client serveur privilégié : ne jamais exposer au navigateur
    const admin = ctx.supabaseAdmin;

    if (!admin) {
      throw new Error("Client administratif Supabase indisponible.");
    }

    // Vérification du super administrateur actif
    const { data: caller, error: callerError } = await admin
      .from("profiles")
      .select("id, global_role, active")
      .eq("id", callerId)
      .maybeSingle();

    if (
      callerError ||
      !caller ||
      caller.global_role !== "super_admin" ||
      caller.active !== true
    ) {
      return errorResponse(
        "Accès refusé : seuls les super administrateurs actifs peuvent effectuer cette opération.",
        403,
      );
    }

    // Lecture de la requête
    let body: Record<string, unknown>;

    try {
      body = await req.json();
    } catch {
      return errorResponse("Corps JSON invalide.");
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return errorResponse("Données invalides.");
    }

    const action = requiredString(body.action, "action");

    /* ========================================================
       ACTION 1 : CREATION ET INVITATION
       ======================================================== */

    if (action === "create_user") {
      const fullName = requiredString(body.full_name, "full_name");
      const email = requiredString(body.email, "email").toLowerCase();
      const globalRole = body.global_role ?? "user";

      const organizationId =
        typeof body.organization_id === "string"
          ? body.organization_id.trim()
          : "";

      const membershipRole = body.membership_role ?? "member";

      if (!validEmail(email)) throw new Error("Adresse email invalide.");
      if (!validGlobalRole(globalRole)) throw new Error("Rôle global invalide.");

      if (organizationId && !validMembershipRole(membershipRole)) {
        throw new Error("Rôle d'organisation invalide.");
      }

      if (organizationId) {
        await checkOrganization(admin, organizationId);
      }

      const { data: invitation, error: inviteError } =
        await admin.auth.admin.inviteUserByEmail(email, {
          data: { full_name: fullName },
        });

      if (inviteError || !invitation?.user) {
        throw new Error(
          inviteError?.message ?? "Impossible d'inviter cet utilisateur.",
        );
      }

      const newUserId = invitation.user.id;

      try {
        // Le trigger handle_new_user doit créer le profil.
        const { data: profile, error: readError } = await admin
          .from("profiles")
          .select("id")
          .eq("id", newUserId)
          .maybeSingle();

        if (readError || !profile) {
          throw new Error(
            "Profil non créé. Vérifiez le trigger handle_new_user.",
          );
        }

        const { error: updateError } = await admin
          .from("profiles")
          .update({
            full_name: fullName,
            global_role: globalRole,
            active: true,
          })
          .eq("id", newUserId);

        if (updateError) throw new Error(updateError.message);

        if (organizationId) {
          const { error: membershipError } = await admin
            .from("organization_members")
            .insert({
              user_id: newUserId,
              organization_id: organizationId,
              role: membershipRole,
              active: true,
            });

          if (membershipError) throw new Error(membershipError.message);
        }

        return jsonResponse({
          success: true,
          message: "Utilisateur invité avec succès.",
          user_id: newUserId,
        });
      } catch (creationError) {
        await admin.auth.admin.deleteUser(newUserId);
        throw creationError;
      }
    }

    /* ========================================================
       ACTION 2 : MODIFICATION DU PROFIL
       ======================================================== */

    if (action === "update_user") {
      const userId = requiredString(body.user_id, "user_id");
      const fullName = requiredString(body.full_name, "full_name");
      const globalRole = body.global_role;

      if (!validGlobalRole(globalRole)) {
        throw new Error("Rôle global invalide.");
      }

      if (userId === callerId && globalRole !== "super_admin") {
        throw new Error(
          "Vous ne pouvez pas retirer votre propre rôle de super administrateur.",
        );
      }

      if (globalRole !== "super_admin") {
        await protectLastSuperAdmin(admin, userId);
      }

      const { data, error } = await admin
        .from("profiles")
        .update({
          full_name: fullName,
          global_role: globalRole,
        })
        .eq("id", userId)
        .select("id, full_name, global_role")
        .maybeSingle();

      if (error || !data) {
        throw new Error(error?.message ?? "Profil introuvable.");
      }

      return jsonResponse({
        success: true,
        message: "Profil modifié avec succès.",
        user: data,
      });
    }

    /* ========================================================
       ACTION 3 : ACTIVATION / DESACTIVATION
       ======================================================== */

    if (action === "set_user_active") {
      const userId = requiredString(body.user_id, "user_id");

      if (typeof body.active !== "boolean") {
        throw new Error("La valeur active doit être vraie ou fausse.");
      }

      if (!body.active) {
        if (userId === callerId) {
          throw new Error("Vous ne pouvez pas désactiver votre propre compte.");
        }

        await protectLastSuperAdmin(admin, userId);
      }

      const { data, error } = await admin
        .from("profiles")
        .update({ active: body.active })
        .eq("id", userId)
        .select("id, active")
        .maybeSingle();

      if (error || !data) {
        throw new Error(error?.message ?? "Utilisateur introuvable.");
      }

      return jsonResponse({
        success: true,
        message: body.active ? "Compte activé." : "Compte désactivé.",
        user: data,
      });
    }

    /* ========================================================
       ACTION 4 : SUPPRESSION D'UN UTILISATEUR
       ======================================================== */

    if (action === "delete_user") {
      const userId = requiredString(body.user_id, "user_id");

      if (userId === callerId) {
        throw new Error("Vous ne pouvez pas supprimer votre propre compte.");
      }

      await protectLastSuperAdmin(admin, userId);

      const { error } = await admin.auth.admin.deleteUser(userId);

      if (error) {
        throw new Error(`Suppression impossible : ${error.message}`);
      }

      return jsonResponse({
        success: true,
        message: "Utilisateur supprimé.",
        user_id: userId,
      });
    }

    /* ========================================================
       ACTION 5 : MODIFICATION D'UNE APPARTENANCE
       ======================================================== */

    if (action === "update_membership") {
      const membershipId = requiredString(body.membership_id, "membership_id");
      const organizationId = requiredString(body.organization_id, "organization_id");
      const role = body.role;

      if (!validMembershipRole(role)) {
        throw new Error("Rôle d'organisation invalide.");
      }

      if (typeof body.active !== "boolean") {
        throw new Error("La valeur active doit être vraie ou fausse.");
      }

      await checkOrganization(admin, organizationId);

      const { data, error } = await admin
        .from("organization_members")
        .update({
          organization_id: organizationId,
          role,
          active: body.active,
        })
        .eq("id", membershipId)
        .select("id, user_id, organization_id, role, active")
        .maybeSingle();

      if (error || !data) {
        throw new Error(error?.message ?? "Appartenance introuvable.");
      }

      return jsonResponse({
        success: true,
        message: "Appartenance modifiée.",
        membership: data,
      });
    }

    /* ========================================================
       ACTION 6 : SUPPRESSION D'UNE APPARTENANCE
       ======================================================== */

    if (action === "delete_membership") {
      const membershipId = requiredString(body.membership_id, "membership_id");

      const { data: membership, error: readError } = await admin
        .from("organization_members")
        .select("id, organization_id, role")
        .eq("id", membershipId)
        .maybeSingle();

      if (readError || !membership) {
        throw new Error("Appartenance introuvable.");
      }

      if (
        membership.role === "org_admin" &&
        membership.organization_id
      ) {
        const { count, error: countError } = await admin
          .from("organization_members")
          .select("id", { count: "exact", head: true })
          .eq("organization_id", membership.organization_id)
          .eq("role", "org_admin")
          .eq("active", true);

        if (countError) throw new Error(countError.message);

        if ((count ?? 0) <= 1) {
          throw new Error(
            "Impossible de supprimer la dernière appartenance active d'administrateur de cette organisation.",
          );
        }
      }

      const { error } = await admin
        .from("organization_members")
        .delete()
        .eq("id", membershipId);

      if (error) throw new Error(error.message);

      return jsonResponse({
        success: true,
        message: "Appartenance supprimée.",
        membership_id: membershipId,
      });
    }

    return errorResponse(`Action non reconnue : ${action}`);
  } catch (error) {
    console.error("ADMIN USER MANAGEMENT ERROR:", error);

    return errorResponse(
      error instanceof Error
        ? error.message
        : "Une erreur interne est survenue.",
      400,
    );
  }
}

/* ============================================================
   6. POINT D'ENTREE SUPABASE
   withSupabase gère l'authentification et le CORS.
   ============================================================ */

export default {
  fetch: withSupabase(
    { auth: "user" },
    handleAdminAction,
  ),
};
