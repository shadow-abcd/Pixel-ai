"use client";

import { useWorkspace } from "./context";
import { bytesLabel, dateLabel } from "@/lib/format";
import { iconForKind, imageUrl, stringDate } from "./shared";
import type { Asset } from "./shared";

export function AssetCard({ asset }: { asset: Asset }) {
  const { assets, changeAsset, length, loading, title, trashMode } = useWorkspace();
  return <article className="asset-card" key={asset.id}>
    <div className="asset-card-preview">{asset.kind === "image" && asset.hasFile ? <img src={imageUrl(asset)} alt={asset.prompt || asset.name} loading="lazy" /> : asset.kind === "audio" && asset.hasFile ? <audio src={imageUrl(asset)} controls preload="none" aria-label={`Preview ${asset.name}`} /> : asset.kind === "video" && asset.hasFile ? <video src={imageUrl(asset)} controls preload="none" aria-label={`Preview ${asset.name}`} /> : asset.content ? <span className="text-preview">{asset.content.slice(0, 280)}</span> : <span>{iconForKind[asset.kind] || "▧"}</span>}</div>
    <div className="asset-card-body"><div className="asset-card-title"><strong title={asset.name}>{asset.name}</strong><button aria-label={asset.favorite ? "Remove favorite" : "Favorite asset"} onClick={() => changeAsset(asset, "favorite")}>{asset.favorite ? "★" : "☆"}</button></div><div className="asset-card-meta"><span>{asset.kind} · {stringDate(asset.createdAt)}</span><span>{bytesLabel(asset.sizeBytes)}</span></div>{asset.folder && <div className="asset-card-meta"><span>▧ {asset.folder}</span></div>}{asset.tags?.length > 0 && <div className="asset-card-meta"><span>#{asset.tags.join(" · #")}</span></div>}<div className="asset-card-actions">{trashMode ? <><button onClick={() => changeAsset(asset, "restore")}>Restore</button><button className="danger-action" onClick={() => changeAsset(asset, "permanent")}>Delete forever</button></> : <><a href={`/api/assets/${asset.id}/file?download=true`}>Download ↓</a><button onClick={() => changeAsset(asset, "rename")}>Rename</button><button onClick={() => changeAsset(asset, "move")}>Move</button><button onClick={() => changeAsset(asset, "duplicate")}>Duplicate</button><button onClick={() => changeAsset(asset, "folder")}>Folder</button><button onClick={() => changeAsset(asset, "tags")}>Tags</button><button onClick={() => changeAsset(asset, "trash")}>Trash</button></>}</div></div>
  </article>;
}
