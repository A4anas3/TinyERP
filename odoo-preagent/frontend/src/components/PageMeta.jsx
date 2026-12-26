import { useEffect } from "react";

export default function PageMeta({ title }) {
  useEffect(() => {
    if (title) document.title = title;
  }, [title]);
  return null;
}
