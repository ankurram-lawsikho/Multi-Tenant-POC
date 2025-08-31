import { EntitySchema } from "typeorm";

export const Course = new EntitySchema({
  name: "Course",
  tableName: "courses",
  columns: {
    id: {
      primary: true,
      type: "int",
      generated: true,
    },
    title: {
      type: "varchar",
      length: 255,
    },
    description: {
      type: "text",
      nullable: true,
    },
    content: {
      type: "text",
      nullable: true,
    },
    duration: {
      type: "int", // in minutes
      nullable: true,
    },
    difficulty: {
      type: "enum",
      enum: ["Beginner", "Intermediate", "Advanced"],
      default: "Beginner",
    },
    status: {
      type: "enum",
      enum: ["Draft", "Published", "Archived"],
      default: "Draft",
    },
    createdAt: {
      type: "timestamp",
      createDate: true,
    },
    updatedAt: {
      type: "timestamp",
      updateDate: true,
    },
  },
  relations: {
    team: {
      type: "many-to-one",
      target: "Team",
      joinColumn: {
        name: "teamId",
      },
      onDelete: "CASCADE",
    },
  },
});
