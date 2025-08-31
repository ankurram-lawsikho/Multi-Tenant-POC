import jwt from "jsonwebtoken";

export function signToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      orgTeams: user.permissions.map((p) => ({
        org: p.team.organization.name,
        team: p.team.name,
        role: p.role,
      })),
    },
    process.env.JWT_SECRET || "secret",
    { expiresIn: "1h" }
  );
}

export function verifyToken(token) {
  return jwt.verify(token, process.env.JWT_SECRET || "secret");
}
