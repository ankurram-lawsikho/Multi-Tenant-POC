import { EntitySchema } from "typeorm";

export const Organization = new EntitySchema({
  name: "Organization",
  columns: {
    id: {
      primary: true,
      type: "int",
      generated: true
    },
    name: {
      type: "varchar"
    }
  },
  relations: {
    teams: {
      type: "one-to-many",
      target: "Team",
      inverseSide: "organization"
    }
  }
});
