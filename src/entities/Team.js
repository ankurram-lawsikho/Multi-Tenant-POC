import { EntitySchema } from "typeorm";

export const Team = new EntitySchema({
  name: "Team",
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
    organization: {
      type: "many-to-one",
      target: "Organization",
      inverseSide: "teams"
    },
    permissions: {
      type: "one-to-many",
      target: "Permission",
      inverseSide: "team"
    }
  }
});
