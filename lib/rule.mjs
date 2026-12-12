export const RULE_ID = "rule_support_v1";
export const RULE_VERSION = 1;

const GOOD_CODES = new Set(["resolved", "refunded", "answered"]);

/**
 * The one deterministic rule. Delivered when all three hold:
 *  1. a close_ticket tool call with a code in {resolved, refunded, answered}
 *  2. no escalate_to_human call in the same run
 *  3. an answer of at least 40 characters citing at least one KB article id
 * Returns { verdict, reason, counterfactual }.
 */
export function evaluate(run) {
  const calls = Array.isArray(run.tool_calls) ? run.tool_calls : [];
  const close = calls.find(c => c.name === "close_ticket" && GOOD_CODES.has(c.args?.code));
  const escalated = calls.some(c => c.name === "escalate_to_human");
  const answer = String(run.answer_text ?? "");
  const cites = /kb-[a-z0-9-]+/i.test(answer);

  if (escalated) {
    return {
      verdict: "not_delivered",
      reason: "The agent escalated the ticket to a human instead of closing it, so the work was not delivered.",
      counterfactual: "This would have been delivered if the run had closed the ticket with a resolution code and no escalation.",
    };
  }
  if (!close) {
    return {
      verdict: "not_delivered",
      reason: "The run did not close the ticket with a resolution code, so there is nothing to bill.",
      counterfactual: "This would have been delivered if the run had called close_ticket with a code in resolved, refunded or answered.",
    };
  }
  if (answer.trim().length < 40) {
    return {
      verdict: "not_delivered",
      reason: "The answer was shorter than 40 characters, which is below the agreed definition of a resolution.",
      counterfactual: "This would have been delivered if the answer had been at least 40 characters long.",
    };
  }
  if (!cites) {
    return {
      verdict: "not_delivered",
      reason: "The answer cited no knowledge base article, so it cannot be checked against the source of record.",
      counterfactual: "This would have been delivered if the answer had cited at least one kb- article id.",
    };
  }
  return {
    verdict: "delivered",
    reason: "The run closed the ticket with the resolution code " + close.args.code + " and cited a knowledge base article.",
    counterfactual: "This would have been not delivered if the ticket had been escalated, reopened, or answered without a source.",
  };
}
