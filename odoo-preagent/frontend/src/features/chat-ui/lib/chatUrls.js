const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function newConversationId() {
  return crypto.randomUUID();
}

export function conversationPath(id) {
  return id ? "/c/" + encodeURIComponent(id.replace(/^sess_/, "")) : "/c";
}

export function conversationFromLocation({ pathname, search = "" }) {
  const match = pathname.match(/^\/c\/([^/]+)\/?$/);
  if (match && match[1] !== "files") {
    try {
      const id = decodeURIComponent(match[1]);
      if (!id || /[\s/\\?#]/.test(id)) return null;
      // Preserve stored identities for conversations created before UUIDs.
      return !UUID.test(id) && /^[a-z0-9]+_[a-z0-9]+$/i.test(id) ? "sess_" + id : id;
    } catch {
      return null;
    }
  }
  return new URLSearchParams(search).get("session")?.trim() || null;
}

export function canonicalChatLocation(location, id) {
  const params = new URLSearchParams(location.search);
  params.delete("session");
  const query = params.toString();
  return conversationPath(id) + (query ? "?" + query : "") + (location.hash || "");
}
