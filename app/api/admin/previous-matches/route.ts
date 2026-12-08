import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { verifyToken } from "@/lib/auth";
import dbConnect from "@/lib/mongodb";
import PreviousMatch from "@/models/PreviousMatch";
import Event from "@/models/Event";
import User from "@/models/User";

async function getOrganizerId() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  return payload?.role === "ORGANIZER" ? String(payload.userId) : null;
}

export async function GET() {
  const organizerId = await getOrganizerId();
  if (!organizerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();
  
  // Find all completed events for this organizer
  const completedEventIds = await Event.find(
    { organizerId, status: "COMPLETED" },
    { _id: 1 }
  ).then((events) => events.map((e) => e._id));

  // Get previous matches from completed events or manual matches
  const previousMatches = await PreviousMatch.find({
    organizerId,
    $or: [
      { source: "MANUAL" },
      { source: "EVENT", sourceEventId: { $in: completedEventIds } },
    ],
  })
    .populate("giver", "name")
    .populate("receiver", "name")
    .sort({ createdAt: -1 });

  return NextResponse.json({ previousMatches });
}

export async function POST(req: Request) {
  const organizerId = await getOrganizerId();
  if (!organizerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { giverId, receiverId, label } = await req.json();
  if (
    !mongoose.isValidObjectId(giverId) ||
    !mongoose.isValidObjectId(receiverId) ||
    giverId === receiverId ||
    typeof label !== "string" ||
    !label.trim()
  ) {
    return NextResponse.json(
      { error: "Valid giver, receiver, and label are required" },
      { status: 400 }
    );
  }

  await dbConnect();
  const ownedUsers = await User.countDocuments({
    _id: { $in: [giverId, receiverId] },
    createdBy: organizerId,
    role: "USER",
  });

  if (ownedUsers !== 2) {
    return NextResponse.json(
      { error: "Both participants must belong to this organizer" },
      { status: 400 }
    );
  }

  const previousMatch = await PreviousMatch.create({
    organizerId,
    giver: giverId,
    receiver: receiverId,
    label: label.trim(),
    source: "MANUAL",
  });

  return NextResponse.json({ previousMatch }, { status: 201 });
}

export async function DELETE(req: Request) {
  const organizerId = await getOrganizerId();
  if (!organizerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const id = new URL(req.url).searchParams.get("id");
  if (!id || !mongoose.isValidObjectId(id)) {
    return NextResponse.json({ error: "Valid ID required" }, { status: 400 });
  }

  await dbConnect();
  const deletedMatch = await PreviousMatch.findOneAndDelete({
    _id: id,
    organizerId,
  });

  if (!deletedMatch) {
    return NextResponse.json({ error: "Previous match not found" }, { status: 404 });
  }

  return NextResponse.json({ success: true });
}
