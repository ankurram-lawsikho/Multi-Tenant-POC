import { EntitySchema } from "typeorm";

export const User = new EntitySchema({
  name: "User",
  columns: {
    id: {
      primary: true,
      type: "int",
      generated: true
    },
    email: {
      type: "varchar",
      unique: true
    },
    password: {
      type: "varchar"
    },
    firstName: {
      type: "varchar"
    },
    lastName: {
      type: "varchar"
    }
  },
  relations: {
    permissions: {
      type: "one-to-many",
      target: "Permission",
      inverseSide: "user"
    }
  }
});
