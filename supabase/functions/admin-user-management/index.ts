
/* ============================================================
   U-MEAL PRO
   SUPABASE EDGE FUNCTION
   ADMINISTRATION DES UTILISATEURS
   Version 1.0.0

   Fonctionnalités :
   - Création et invitation des utilisateurs
   - Modification des profils
   - Activation / désactivation des comptes
   - Suppression des utilisateurs
   - Modification des appartenances aux organisations
   - Suppression des appartenances

   SECURITE :
   - Authentification Supabase obligatoire
   - Accès réservé au super administrateur actif
   - Service Role uniquement côté serveur
   ============================================================ */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/* ============================================================
   1. CONFIGURATION
   ============================================================ */

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";

const SUPABASE_ANON_KEY =
  Deno.env.get("SUPABASE_ANON_KEY") ??
  Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ??
  "";

const SUPABASE_SERVICE_ROLE_KEY =
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

/* ============================================================
   2. REPONSES HTTP
   ============================================================ */

function response(
  data: Record<string, unknown>,
  status = 200,
) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
    },
  });
}

function errorResponse(message: string, status = 400) {
  return response(
    {
      success: false,
      error: message,
    },
    status,
  );
}

/* ============================================================
   3. VALIDATION DES DONNEES
   ============================================================ */

function requiredString(
  value: unknown,
  field: string,
): string {
  if (
    typeof value !== "string" ||
    value.trim().length === 0
  ) {
    throw new Error(`Champ obligatoire : ${field}`);
  }

  return value.trim();
}

function validRole(role: unknown): boolean {
  return role === "super_admin" || role === "user";
}

function validMembershipRole(role: unknown): boolean {
  return role === "org_admin" || role === "member";
}

function validEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

/* ============================================================
   4. PROTECTION DU DERNIER SUPER ADMINISTRATEUR
   ============================================================ */

async function protectLastSuperAdmin(
  admin: ReturnType<typeof createClient>,
  userId: string,
) {
  const { data: target, error: targetError } = await admin
    .from("profiles")
    .select("id, global_role, active")
    .eq("id", userId)
    .maybeSingle();

  if (targetError) {
    throw new Error(targetError.message);
  }

  if (
    !target ||
    target.global_role !== "super_admin" ||
    target.active !== true
  ) {
    return;
  }

  const { count, error } = await admin
    .from("profiles")
    .select("id", {
      count: "exact",
      head: true,
    })
    .eq("global_role", "super_admin")
    .eq("active", true);

  if (error) {
    throw new Error(error.message);
  }

  if ((count ?? 0) <= 1) {
    throw new Error(
      "Impossible : vous ne pouvez pas supprimer ou désactiver le dernier super administrateur actif.",
    );
  }
}

/* ============================================================
   5. FONCTION PRINCIPALE
   ============================================================ */

Deno.serve(async (req: Request) => {
  /* OPTIONS : CORS */

  if (req.method === "OPTIONS") {
    return new Response("ok", {
      headers: CORS_HEADERS,
    });
  }

  if (req.method !== "POST") {
    return errorResponse("Méthode non autorisée.", 405);
  }

  /* Vérification des secrets */

  if (
    !SUPABASE_URL ||
    !SUPABASE_ANON_KEY ||
    !SUPABASE_SERVICE_ROLE_KEY
  ) {
    return errorResponse(
      "Configuration Supabase incomplète. Vérifiez les secrets de la fonction.",
      500,
    );
  }

  try {
    /* ========================================================
       6. AUTHENTIFICATION DE L'ADMINISTRATEUR
       ======================================================== */

    const authorization = req.headers.get("Authorization");

    if (!authorization?.startsWith("Bearer ")) {
      return errorResponse(
        "Authentification obligatoire.",
        401,
      );
    }

    const token = authorization.substring(7).trim();

    if (!token) {
      return errorResponse("Jeton invalide.", 401);
    }

    const authClient = createClient(
      SUPABASE_URL,
      SUPABASE_ANON_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
        global: {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        },
      },
    );

    const { data: authData, error: authError } =
      await authClient.auth.getUser(token);

    if (authError || !authData.user) {
      return errorResponse(
        "Session invalide ou expirée.",
        401,
      );
    }

    const callerId = authData.user.id;

    /* Client administratif : serveur uniquement */

    const admin = createClient(
      SUPABASE_URL,
      SUPABASE_SERVICE_ROLE_KEY,
      {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
        },
      },
    );

    /* ========================================================
       7. VERIFICATION DU ROLE SUPER ADMIN
       ======================================================== */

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

    /* ========================================================
       8. LECTURE DE LA DEMANDE
       ======================================================== */

    let body: Record<string, unknown>;

    try {
      body = await req.json();
    } catch {
      return errorResponse("Corps de requête JSON invalide.");
    }

    if (
      !body ||
      typeof body !== "object" ||
      Array.isArray(body)
    ) {
      return errorResponse("Données de requête invalides.");
    }

    const action = requiredString(
      body.action,
      "action",
    );

    /* ========================================================
       9. CREATION ET INVITATION D'UN UTILISATEUR
       ======================================================== */

    if (action === "create_user") {
      const fullName = requiredString(
        body.full_name,
        "full_name",
      );

      const email = requiredString(
        body.email,
        "email",
      ).toLowerCase();

      const globalRole = body.global_role ?? "user";

      const organizationId =
        typeof body.organization_id === "string"
          ? body.organization_id.trim()
          : "";

      const membershipRole =
        body.membership_role ?? "member";

      if (!validEmail(email)) {
        throw new Error("Adresse email invalide.");
      }

      if (!validRole(globalRole)) {
        throw new Error("Rôle global invalide.");
      }

      if (
        organizationId &&
        !validMembershipRole(membershipRole)
      ) {
        throw new Error(
          "Rôle d'organisation invalide.",
        );
      }

      if (organizationId) {
        const { data: organization, error } = await admin
          .from("organizations")
          .select("id")
          .eq("id", organizationId)
          .maybeSingle();

        if (error || !organization) {
          throw new Error(
            "Organisation introuvable.",
          );
        }
      }

      const { data: invitation, error: inviteError } =
        await admin.auth.admin.inviteUserByEmail(
          email,
          {
            data: {
              full_name: fullName,
            },
          },
        );

      if (inviteError || !invitation.user) {
        throw new Error(
          inviteError?.message ??
            "Impossible d'inviter cet utilisateur.",
        );
      }

      const newUserId = invitation.user.id;

      try {
        /* Le trigger handle_new_user doit créer le profil. */

        const { data: profile, error: profileReadError } =
          await admin
            .from("profiles")
            .select("id")
            .eq("id", newUserId)
            .maybeSingle();

        if (profileReadError || !profile) {
          throw new Error(
            "Le profil n'a pas été créé. Vérifiez le trigger handle_new_user.",
          );
        }

        const { error: profileError } = await admin
          .from("profiles")
          .update({
            full_name: fullName,
            global_role: globalRole,
            active: true,
          })
          .eq("id", newUserId);

        if (profileError) {
          throw new Error(profileError.message);
        }

        if (organizationId) {
          const { error: membershipError } = await admin
            .from("organization_members")
            .insert({
              user_id: newUserId,
              organization_id: organizationId,
              role: membershipRole,
              active: true,
            });

          if (membershipError) {
            throw new Error(membershipError.message);
          }
        }

        return response({
          success: true,
          message: "Utilisateur invité avec succès.",
          user_id: newUserId,
        });
      } catch (creationError) {
        /* Annulation de l'invitation si création incomplète. */

        await admin.auth.admin.deleteUser(newUserId);

        throw creationError;
      }
    }

    /* ========================================================
       10. MODIFICATION D'UN PROFIL
       ======================================================== */

    if (action === "update_user") {
      const userId = requiredString(
        body.user_id,
        "user_id",
      );

      const fullName = requiredString(
        body.full_name,
        "full_name",
      );

      const globalRole = body.global_role;

      if (!validRole(globalRole)) {
        throw new Error("Rôle global invalide.");
      }

      if (
        userId === callerId &&
        globalRole !== "super_admin"
      ) {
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
        throw new Error(
          error?.message ?? "Profil introuvable.",
        );
      }

      return response({
        success: true,
        message: "Profil modifié avec succès.",
        user: data,
      });
    }

    /* ========================================================
       11. ACTIVATION / DESACTIVATION D'UN COMPTE
       ======================================================== */

    if (action === "set_user_active") {
      const userId = requiredString(
        body.user_id,
        "user_id",
      );

      if (typeof body.active !== "boolean") {
        throw new Error(
          "La valeur active doit être vraie ou fausse.",
        );
      }

      if (!body.active) {
        if (userId === callerId) {
          throw new Error(
            "Vous ne pouvez pas désactiver votre propre compte.",
          );
        }

        await protectLastSuperAdmin(admin, userId);
      }

      const { data, error } = await admin
        .from("profiles")
        .update({
          active: body.active,
        })
        .eq("id", userId)
        .select("id, active")
        .maybeSingle();

      if (error || !data) {
        throw new Error(
          error?.message ?? "Utilisateur introuvable.",
        );
      }

      return response({
        success: true,
        message: body.active
          ? "Compte activé."
          : "Compte désactivé.",
        user: data,
      });
    }

    /* ========================================================
       12. SUPPRESSION D'UN UTILISATEUR
       ======================================================== */

    if (action === "delete_user") {
      const userId = requiredString(
        body.user_id,
        "user_id",
      );

      if (userId === callerId) {
        throw new Error(
          "Vous ne pouvez pas supprimer votre propre compte.",
        );
      }

      await protectLastSuperAdmin(admin, userId);

      const { error } = await admin.auth.admin.deleteUser(
        userId,
      );

      if (error) {
        throw new Error(
          `Suppression impossible : ${error.message}. Vérifiez les contraintes de clés étrangères.`,
        );
      }

      return response({
        success: true,
        message: "Utilisateur supprimé.",
        user_id: userId,
      });
    }

    /* ========================================================
       13. MODIFICATION D'UNE APPARTENANCE
       ======================================================== */

    if (action === "update_membership") {
      const membershipId = requiredString(
        body.membership_id,
        "membership_id",
      );

      const organizationId = requiredString(
        body.organization_id,
        "organization_id",
      );

      const role = body.role;

      if (!validMembershipRole(role)) {
        throw new Error(
          "Rôle d'organisation invalide.",
        );
      }

      if (typeof body.active !== "boolean") {
        throw new Error(
          "La valeur active doit être vraie ou fausse.",
        );
      }

      const { data: organization, error: orgError } =
        await admin
          .from("organizations")
          .select("id")
          .eq("id", organizationId)
          .maybeSingle();

      if (orgError || !organization) {
        throw new Error("Organisation introuvable.");
      }

      const { data, error } = await admin
        .from("organization_members")
        .update({
          organization_id: organizationId,
          role,
          active: body.active,
        })
        .eq("id", membershipId)
        .select(
          "id, user_id, organization_id, role, active",
        )
        .maybeSingle();

      if (error || !data) {
        throw new Error(
          error?.message ??
            "Appartenance introuvable.",
        );
      }

      return response({
        success: true,
        message: "Appartenance modifiée.",
        membership: data,
      });
    }

    /* ========================================================
       14. SUPPRESSION D'UNE APPARTENANCE
       ======================================================== */

    if (action === "delete_membership") {
      const membershipId = requiredString(
        body.membership_id,
        "membership_id",
      );

      const { data: membership, error: readError } =
        await admin
          .from("organization_members")
          .select("id, organization_id, role")
          .eq("id", membershipId)
          .maybeSingle();

      if (readError || !membership) {
        throw new Error(
          "Appartenance introuvable.",
        );
      }

      if (
        membership.role === "org_admin" &&
        membership.organization_id
      ) {
        const { count, error: countError } = await admin
          .from("organization_members")
          .select("id", {
            count: "exact",
            head: true,
          })
          .eq(
            "organization_id",
            membership.organization_id,
          )
          .eq("role", "org_admin")
          .eq("active", true);

        if (countError) {
          throw new Error(countError.message);
        }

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

      if (error) {
        throw new Error(error.message);
      }

      return response({
        success: true,
        message: "Appartenance supprimée.",
        membership_id: membershipId,
      });
    }

    /* ========================================================
       15. ACTION INCONNUE
       ======================================================== */

    return errorResponse(
      `Action non reconnue : ${action}`,
    );

  } catch (error) {
    console.error(
      "ADMIN USER MANAGEMENT ERROR:",
      error,
    );

    return errorResponse(
      error instanceof Error
        ? error.message
        : "Une erreur interne est survenue.",
      400,
    );
  }
});
