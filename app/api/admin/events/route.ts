import { NextResponse } from "next/server";
import dbConnect from "@/lib/mongodb";
import Event from "@/models/Event";
import PreviousMatch from "@/models/PreviousMatch";
import User from "@/models/User"; // Ensure User model is registered for populate
import { verifyToken } from "@/lib/auth";
import { cookies } from "next/headers";

async function checkAdmin() {
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  if (!token) return false;
  const payload: any = await verifyToken(token);
  return payload && payload.role === "ORGANIZER";
}

export async function GET() {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload: any = await verifyToken(token!);

  await dbConnect();

  // Server-only toggle; never exposed to the client bundle
  const devMatchesVisible = process.env.DEV_SHOW_MATCHES === "true";

  // Filter by organizerId to ensure isolation
  const query = Event.find({ organizerId: payload.userId }).sort({
    createdAt: -1,
  });

  if (devMatchesVisible) {
    query.populate("matches.receiver", "name");
  } else {
    query.select("-matches.receiver");
  }

  const events = await query;

  if (!devMatchesVisible) {
    return NextResponse.json({ events, devMatchesVisible });
  }

  const eventsWithReceiverNames = events.map((event) => {
    const plainEvent = event.toObject();
    const matches = (plainEvent.matches as any[]).map((match: any) => ({
      giver: String(match.giver),
      receiver: String(match.receiver._id),
      receiverName: match.receiver.name,
      isRevealed: match.isRevealed,
      giverRevealedDate: match.giverRevealedDate,
    }));
    return { ...plainEvent, matches };
  });

  return NextResponse.json({
    events: eventsWithReceiverNames,
    devMatchesVisible,
  });
}

export async function POST(req: Request) {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();
  const { name, giftLimit, giftDate } = await req.json();
  console.log(name, giftLimit, giftDate);
  // Get organizer ID
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload: any = await verifyToken(token!);

  const event = await Event.create({
    name,
    giftLimit: giftLimit || 20,
    giftDate: giftDate ? new Date(giftDate) : undefined,
    organizerId: payload.userId,
    status: "ACTIVE",
  });
  console.log(event);

  return NextResponse.json({ event });
}

export async function PUT(req: Request) {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();
  const { id, giftLimit, status } = await req.json();

  if (!id) {
    return NextResponse.json({ error: "ID required" }, { status: 400 });
  }

  // Ensure event belongs to this organizer
  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload: any = await verifyToken(token!);

  const updateData: any = {};
  if (giftLimit !== undefined) {
    updateData.giftLimit = Number(giftLimit);
  }
  if (status !== undefined) {
    updateData.status = status;
  }

  const event = await Event.findOneAndUpdate(
    { _id: id, organizerId: payload.userId },
    updateData,
    { new: true }
  );

  if (!event) {
    return NextResponse.json(
      { error: "Event not found or unauthorized" },
      { status: 404 }
    );
  }

  return NextResponse.json({ event });
}

export async function DELETE(req: Request) {
  if (!(await checkAdmin())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  await dbConnect();
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "ID required" }, { status: 400 });
  }

  const cookieStore = await cookies();
  const token = cookieStore.get("token")?.value;
  const payload: any = await verifyToken(token!);

  const deletedEvent = await Event.findOneAndDelete({
    _id: id,
    organizerId: payload.userId,
  });

  if (!deletedEvent) {
    return NextResponse.json(
      { error: "Event not found or unauthorized" },
      { status: 404 }
    );
  }

  // Un-block this draw's pairs so they can be re-matched in a future event
  await PreviousMatch.deleteMany({
    organizerId: payload.userId,
    sourceEventId: deletedEvent._id,
  });

  return NextResponse.json({ success: true });
}
