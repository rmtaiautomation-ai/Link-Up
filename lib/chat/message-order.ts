/** Keep deferred call-start history chronological when it arrives after Cancel or
 * another message. Ordinary ordered arrivals retain the fast append path.
 */
export function insertReceivedMessage<T extends { id: string; createdAt: string }>(messages: T[], incoming: T): T[] {
  if (messages.some(message => message.id === incoming.id)) return messages;
  const time = Date.parse(incoming.createdAt);
  const last = messages.at(-1);
  if (!last || time >= Date.parse(last.createdAt)) return [...messages, incoming];
  const index = messages.findIndex(message => Date.parse(message.createdAt) > time);
  return index < 0 ? [...messages, incoming] : [...messages.slice(0, index), incoming, ...messages.slice(index)];
}
