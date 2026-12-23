import {createRemoteJWKSet, jwtVerify} from "jose";

// Google publishes these signing keys through the Firebase issuer's OpenID metadata.
const keys = createRemoteJWKSet(new URL(
  "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com"
));

export async function verifyFirebaseIdentity(token, projectId) {
  const {payload, protectedHeader} = await jwtVerify(token, keys, {
    algorithms: ["RS256"],
    issuer: "https://securetoken.google.com/" + projectId,
    audience: projectId,
    requiredClaims: ["sub", "iat", "exp", "auth_time"],
  });
  const now = Math.floor(Date.now() / 1000);
  if (!protectedHeader.kid || payload.aud !== projectId ||
      typeof payload.sub !== "string" || !payload.sub.length || payload.sub.length > 128 ||
      !Number.isSafeInteger(payload.iat) || payload.iat > now ||
      !Number.isSafeInteger(payload.auth_time) || payload.auth_time > now) {
    throw new Error("Invalid Firebase identity");
  }
  return {...payload, uid: payload.sub};
}
