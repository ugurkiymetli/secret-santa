import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import Event from "@/models/Event";
import PreviousMatch from "@/models/PreviousMatch";
import { verifyToken } from "@/lib/auth";
import { generateMatches, matchPairKey } from "@/lib/matching";
import { cookies } from "next/headers";

async function getOrganizerId() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return null;

  const payload = await verifyToken(token);
  return payload?.role === "ORGANIZER" ? String(payload.userId) : null;
}

export async function POST(req: Request) {
  const organizerId = await getOrganizerId();
  if (!organizerId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();
  const reqBody = await req.json();
  const { eventId } = reqBody;

  if (!eventId || !mongoose.isValidObjectId(eventId)) {
    return NextResponse.json({ error: "Event ID required" }, { status: 400 });
  }

  const event = await Event.findOne({ _id: eventId, organizerId });
  if (!event) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  if (!Array.isArray(reqBody.participantIds)) {
    return NextResponse.json(
      { error: "Participant IDs required" },
      { status: 400 }
    );
  }

  const participantIds = [...new Set<string>(reqBody.participantIds)];
  if (
    participantIds.some(
      (participantId) =>
        typeof participantId !== "string" ||
        !mongoose.isValidObjectId(participantId)
    )
  ) {
    return NextResponse.json(
      { error: "One or more participant IDs are invalid" },
      { status: 400 }
    );
  }

  const participants = await User.find({
    _id: { $in: participantIds },
    createdBy: organizerId,
    role: "USER",
  });

  if (participants.length < 2) {
    return NextResponse.json(
      { error: "Not enough participants (min 2)" },
      { status: 400 }
    );
  }

  if (participants.length !== participantIds.length) {
    return NextResponse.json(
      { error: "One or more participants are invalid" },
      { status: 400 }
    );
  }

  const [previousMatches, organizerEvents] = await Promise.all([
    PreviousMatch.find({ organizerId }).select("giver receiver"),
    Event.find({ organizerId }).select("matches.giver matches.receiver"),
  ]);
  const forbiddenPairs = new Set<string>();

  for (const previousMatch of previousMatches) {
    forbiddenPairs.add(
      matchPairKey(String(previousMatch.giver), String(previousMatch.receiver))
    );
  }

  for (const organizerEvent of organizerEvents) {
    for (const match of organizerEvent.matches) {
      forbiddenPairs.add(matchPairKey(String(match.giver), String(match.receiver)));
    }
  }

  let assignments;
  try {
    assignments = generateMatches(
      participants.map((participant) => String(participant._id)),
      forbiddenPairs
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Matching failed";
    return NextResponse.json({ error: message }, { status: 409 });
  }

  const matches = assignments.map(({ giverId, receiverId }) => ({
    giver: giverId,
    receiver: receiverId,
    isRevealed: false,
  }));

  event.participants = participants.map((p) => p._id);
  event.matches = matches as any; // Mongoose casts string ids to ObjectId at runtime
  event.status = "ACTIVE";
  event.matchDate = new Date();
  await event.save();

  await PreviousMatch.insertMany(
    assignments.map(({ giverId, receiverId }) => ({
      organizerId,
      giver: giverId,
      receiver: receiverId,
      label: event.name,
      source: "EVENT",
      sourceEventId: event._id,
    }))
  );

  return NextResponse.json({ success: true, count: participants.length });
}
