
```javascript
import Anthropic from "@anthropic-ai/sdk";
import * as readline from "readline";

const client = new Anthropic();

// Voting system data store
const votingSystem = {
  candidates: [
    "Alice",
    "Bob",
    "Charlie",
    "Diana",
    "Eve",
  ],
  votes: {},
  voters: new Set(),
  conversationHistory: [],
};

// Initialize vote counts
votingSystem.candidates.forEach((candidate) => {
  votingSystem.votes[candidate] = 0;
});

function createReadlineInterface() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

async function question(rl, prompt) {
  return new Promise((resolve) => {
    rl.question(prompt, resolve);
  });
}

function getVotingSystemStatus() {
  const results = votingSystem.candidates
    .map(
      (candidate) =>
        `${candidate}: ${votingSystem.votes[candidate]} votes`
    )
    .join(", ");

  const totalVotes = Object.values(votingSystem.votes).reduce(
    (a, b) => a + b,
    0
  );
  const votersCount = votingSystem.voters.size;

  return `Current voting results: ${results}. Total votes: ${totalVotes}. Total voters: ${votersCount}.`;
}

function castVote(voterName, candidateName) {
  const normalizedCandidate = votingSystem.candidates.find(
    (c) => c.toLowerCase() === candidateName.toLowerCase()
  );

  if (!normalizedCandidate) {
    return `Error: ${candidateName} is not a valid candidate. Valid candidates are: ${votingSystem.candidates.join(", ")}`;
  }

  if (votingSystem.voters.has(voterName)) {
    return `Error: ${voterName} has already voted!`;
  }

  votingSystem.votes[normalizedCandidate]++;
  votingSystem.voters.add(voterName);
  return `Vote registered! ${voterName} voted for ${normalizedCandidate}.`;
}

function displayCandidates() {
  return `Available candidates: ${votingSystem.candidates.join(", ")}`;
}

function getWinner() {
  let maxVotes = -1;
  const winners = [];

  for (const candidate of votingSystem.candidates) {
    const voteCount = votingSystem.votes[candidate];
    if (voteCount > maxVotes) {
      maxVotes = voteCount;
      winners.length = 0;
      winners.push(candidate);
    } else if (voteCount === maxVotes && maxVotes > 0) {
      winners.push(candidate);
    }
  }

  if (maxVotes === -1 || maxVotes === 0) {
    return "No votes have been cast yet.";
  }

  if (winners.length === 1) {
    return `Winner: ${winners[0]} with ${maxVotes} votes!`;
  }

  return `Tie between: ${winners.join(" and ")} with ${maxVotes} votes each.`;
}

async function chat(userMessage) {
  votingSystem.conversationHistory.push({
    role: "user",
    content: userMessage,
  });

  // Build system prompt with current context
  const systemPrompt = `You are a helpful voting system assistant. You help users cast votes and understand voting results.

The voting system is currently tracking votes for these candidates: ${votingSystem.candidates.join(", ")}.

${getVotingSystemStatus()}

When a user wants to vote, they will specify their name and which candidate they want to vote for.
When they ask about results or candidates, provide helpful information.

Available commands you can suggest:
1. Cast a vote: "I want to vote for [candidate name]" - respond that you'll register their vote
2. Show candidates: "Show me the candidates" - list all candidates
3. Show results: "What are the current results?" - show vote counts
4. Show winner: "Who is winning?" - declare the current winner

If a user wants to cast a vote, respond with something like "I'll register a vote for [candidate] from [voter name]" and I will process it.
If a user asks for results or other info, provide helpful information about the voting system.

Be friendly and conversational while assisting with the voting system.`;

  const response = await client.messages.create({
    model: "claude-3-5-sonnet-20241022",
    max_tokens: 1024,
    system: systemPrompt,
    messages: votingSystem.conversationHistory,
  });

  const assistantMessage =
    response.content[0].type === "text" ? response.content[0].text : "";

  votingSystem.conversationHistory.push({
    role: "assistant",
    content: assistantMessage,
  });

  // Parse the assistant's response to see if it contains voting/status commands
  let result = assistantMessage;

  // Check if the response contains voting intent
  const voteMatch = assistantMessage.match(
    /(?:register|process|cast).*?vote.*?for\s+(\w+).*?from\s+(\w+)/i
  );
  if (voteMatch) {
    const candidate = voteMatch[1];
    const voter = voteMatch[2];
    const voteResult = castVote(voter, candidate);
    result += `\n[System: ${voteResult}]`;
  }

  // Check if asking for candidates
  if (
    userMessage.toLowerCase().includes("candidate") &&
    !userMessage.toLowerCase().includes("vote")
  ) {
    result += `\n[System: ${displayCandidates()}]`;
  }

  // Check if asking for results
  if (
    userMessage.toLowerCase().includes("result") ||
    userMessage.toLowerCase().includes("how many")
  ) {
    result += `\n[System: ${getVotingSystemStatus()}]`;
  }

  // Check if asking