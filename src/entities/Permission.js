import { EntitySchema } from "typeorm";

export const Permission = new EntitySchema({
  name: "Permission",
  columns: {
    id: {
      primary: true,
      type: "int",
      generated: true
    },
    role: {
      type: "enum",
      enum: ["Viewer", "Manager", "Admin"]
    }
  },
  relations: {
    user: {
      type: "many-to-one",
      target: "User",
      inverseSide: "permissions"
    },
    team: {
      type: "many-to-one",
      target: "Team",
      inverseSide: "permissions"
    }
  }
});
