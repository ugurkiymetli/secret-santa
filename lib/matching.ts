export interface MatchAssignment {
  giverId: string;
  receiverId: string;
}

export function matchPairKey(giverId: string, receiverId: string) {
  return `${giverId}:${receiverId}`;
}

function shuffled<T>(items: T[], random: () => number) {
  const result = [...items];

  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [result[index], result[swapIndex]] = [result[swapIndex], result[index]];
  }

  return result;
}

export function generateMatches(
  participantIds: string[],
  forbiddenPairs: ReadonlySet<string>,
  random: () => number = Math.random
): MatchAssignment[] {
  const uniqueParticipantIds = [...new Set(participantIds)];

  if (uniqueParticipantIds.length !== participantIds.length) {
    throw new Error("Participant IDs must be unique");
  }

  if (uniqueParticipantIds.length < 2) {
    throw new Error("At least two participants are required");
  }

  const orderedIds = shuffled(uniqueParticipantIds, random);
  const firstId = orderedIds[0];
  const path = [firstId];
  const remainingIds = new Set(orderedIds.slice(1));

  function buildCycle(currentId: string): boolean {
    if (remainingIds.size === 0) {
      return !forbiddenPairs.has(matchPairKey(currentId, firstId));
    }

    const candidates = shuffled([...remainingIds], random).filter(
      (candidateId) =>
        !forbiddenPairs.has(matchPairKey(currentId, candidateId))
    );

    for (const candidateId of candidates) {
      path.push(candidateId);
      remainingIds.delete(candidateId);

      if (buildCycle(candidateId)) {
        return true;
      }

      remainingIds.add(candidateId);
      path.pop();
    }

    return false;
  }

  if (!buildCycle(firstId)) {
    throw new Error(
      "No valid match exists with the selected participants and previous matches"
    );
  }

  return path.map((giverId, index) => ({
    giverId,
    receiverId: path[(index + 1) % path.length],
  }));
}
