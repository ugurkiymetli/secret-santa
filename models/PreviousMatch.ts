import mongoose, { Document, Model, Schema } from "mongoose";

export interface IPreviousMatch extends Document {
  organizerId: mongoose.Types.ObjectId;
  giver: mongoose.Types.ObjectId;
  receiver: mongoose.Types.ObjectId;
  label: string;
  source: "MANUAL" | "EVENT";
  sourceEventId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const PreviousMatchSchema = new Schema(
  {
    organizerId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    giver: { type: Schema.Types.ObjectId, ref: "User", required: true },
    receiver: { type: Schema.Types.ObjectId, ref: "User", required: true },
    label: { type: String, required: true, trim: true },
    source: {
      type: String,
      enum: ["MANUAL", "EVENT"],
      required: true,
    },
    sourceEventId: { type: Schema.Types.ObjectId, ref: "Event" },
  },
  { timestamps: true }
);

PreviousMatchSchema.index({ organizerId: 1, giver: 1, receiver: 1 });

if (process.env.NODE_ENV === "development") {
  delete mongoose.models.PreviousMatch;
}

const PreviousMatch: Model<IPreviousMatch> =
  mongoose.models.PreviousMatch ||
  mongoose.model<IPreviousMatch>("PreviousMatch", PreviousMatchSchema);

export default PreviousMatch;
