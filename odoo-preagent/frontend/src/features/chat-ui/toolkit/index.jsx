import React from "react";
import { A2uiSurfaceCard } from "../components/elements/a2ui/A2uiSurfaceCard";
import { ApprovalPreviewCard } from "../components/elements/ApprovalPreviewCard";
import { ImageGallery } from "../components/elements/ImageGallery";
import { PdfDownloadCard } from "../components/elements/PdfDownloadCard";
import { VectorDiagram } from "../components/elements/VectorDiagram";

function safeParse(val) {
  if (!val) return null;
  if (typeof val === "object") return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
}

export function getA2uiSurfaceArgs(args, result) {
  return safeParse(args) || safeParse(result);
}

export function getLinkCardArgs(args, result) {
  return safeParse(result) || safeParse(args);
}

export function renderVectorDiagram({ args, result }) {
  const data = safeParse(result) || safeParse(args);
  if (!data?.svg) return null;
  return <VectorDiagram svg={data.svg} title={data.title} width={data.width} height={data.height} />;
}

export const erpToolkit = {
  render_a2ui_surface: {
    type: "backend",
    render: ({ args, result }) => {
      const payload = getA2uiSurfaceArgs(args, result);
      return payload ? <A2uiSurfaceCard payload={payload} /> : null;
    },
  },
  erp_propose_po_action: {
    type: "backend",
    render: ({ result }) => {
      const data = safeParse(result);
      return data?.approval_required ? <ApprovalPreviewCard data={data} /> : null;
    },
  },
  generate_svg: {
    type: "backend",
    render: renderVectorDiagram,
  },
  create_pdf: {
    type: "backend",
    render: ({ args, result }) => {
      const data = safeParse(result) || safeParse(args);
      return data ? <PdfDownloadCard data={data} /> : null;
    },
  },
  tavily_web_search: {
    type: "backend",
    render: ({ result }) => {
      const data = safeParse(result);
      return data?.images?.length ? <ImageGallery images={data.images} /> : null;
    },
  },
};

export const toolkit = erpToolkit;
export default erpToolkit;
