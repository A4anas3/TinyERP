import { useQuery } from "@tanstack/react-query";
import aiApi from "@/lib/aiApi";

const base = "/api/showcase/";
const timeout = 15000;

export function useShowcase(path, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["showcase", path],
    staleTime: path === "config" ? 60000 : 300000,
    retry: false,
    queryFn: async ({ signal }) => {
      const { data } = await aiApi.get(base + path, { signal, timeout });
      const profile = path.startsWith("contributors/");
      if (profile ? !data?.slug : !Array.isArray(data)) throw new Error("Unexpected showcase response");
      return data;
    },
  });
}

export async function shareStory(fields) {
  const { data } = await aiApi.post(base + "share-story", fields, { timeout });
  if (data?.status !== "PENDING") throw new Error("Submission not confirmed");
}

export async function submitContribution(fields) {
  const { data } = await aiApi.post(base + "contribute", fields, { timeout });
  if (!data?.id) throw new Error("Contribution not confirmed");
  return data;
}

export async function uploadStoryPhoto(file) {
  const form = new FormData();
  form.append("file", file, file.name || "photo.jpg");
  const { data } = await aiApi.post(base + "upload-photo", form, {
    timeout,
    headers: { "Content-Type": "multipart/form-data" },
  });
  if (!data?.url) throw new Error("Upload failed");
  return data;
}

export function webUrl(value) {
  if (typeof value === "string" && /^\/api\/showcase\/photo\/showcase\/photos\/[a-f0-9]{32}\.jpg$/.test(value.trim())) {
    // Photo paths are relative to the AI API host (apiai.tinyerp.in), not the
    // web/app origin - resolve against the API base so <img> loads the image
    // instead of the site HTML (which fell back to name initials).
    const apiBase = (aiApi.defaults.baseURL || "https://apiai.tinyerp.in").replace(/\/$/, "");
    return apiBase + value.trim();
  }
  try {
    const url = new URL(value);
    if (["https:", "http:"].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {
    // Ignore missing or malformed links.
  }
  return null;
}
