import hashlib
import json
import math
import re
from typing import List, Optional
from sqlalchemy.orm import Session
from ..models.entities import KnowledgeDocument, KnowledgeChunk


def clean_text(raw: str) -> str:
    text = raw.replace("\r\n", "\n")
    text = re.sub(r"[^\S\n]+", " ", text)
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def chunk_text(text: str, chunk_size: int = 420, overlap: int = 70) -> List[str]:
    cleaned = clean_text(text)
    if not cleaned:
        return []
    sentences = re.split(r"(?<=[.!?])\s+|\n+", cleaned)
    chunks: List[str] = []
    buf = ""
    for sent in sentences:
        s = sent.strip()
        if not s:
            continue
        if len(buf) + len(s) + 1 > chunk_size and buf:
            chunks.append(buf.strip())
            buf = f"{buf[-overlap:].strip()} {s}".strip()
        else:
            buf = f"{buf} {s}".strip() if buf else s
    if buf:
        chunks.append(buf.strip())
    return chunks


def compute_embedding(text: str, dims: int = 64) -> List[float]:
    vec = [0.0] * dims
    tokens = [t for t in re.sub(r"[^a-z0-9\s]", " ", text.lower()).split() if len(t) > 2]
    for tok in tokens:
        h = 2166136261
        for ch in tok:
            h ^= ord(ch)
            h = (h * 16777619) & 0xFFFFFFFF
        idx = h % dims
        sign = 1.0 if (h & 1) == 0 else -1.0
        vec[idx] += sign * (1.0 + min(len(tok), 10) / 10.0)
    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [round(v / norm, 5) for v in vec]


def ingest_document(
    db: Session, title: str, source: str, document_type: str, content: str, crop: str = "General"
) -> dict:
    cleaned = clean_text(content)
    content_hash = hashlib.sha256(cleaned.encode("utf-8")).hexdigest()
    existing = db.query(KnowledgeDocument).filter(KnowledgeDocument.content_hash == content_hash).first()
    if existing:
        return {"duplicate": True, "document_id": existing.id, "chunk_count": len(existing.chunks)}

    doc = KnowledgeDocument(
        title=title,
        source=source,
        document_type=document_type,
        content=cleaned,
        content_hash=content_hash,
    )
    db.add(doc)
    db.flush()

    chunks = chunk_text(cleaned)
    for c in chunks:
        db.add(
            KnowledgeChunk(
                document_id=doc.id,
                content=c,
                embedding=compute_embedding(c),
                metadata_json=json.dumps({"title": title, "source": source, "crop": crop}),
            )
        )
    db.commit()
    return {"duplicate": False, "document_id": doc.id, "chunk_count": len(chunks)}


def semantic_search(db: Session, query: str, top_k: int = 4, crop_filter: Optional[str] = None) -> List[dict]:
    q_vec = compute_embedding(query)
    rows = (
        db.query(
            KnowledgeChunk.id,
            KnowledgeChunk.content,
            KnowledgeChunk.metadata_json,
            KnowledgeDocument.title,
            KnowledgeDocument.source,
            KnowledgeChunk.embedding.cosine_distance(q_vec).label("distance"),
        )
        .join(KnowledgeDocument, KnowledgeDocument.id == KnowledgeChunk.document_id)
        .order_by("distance")
        .limit(top_k * 2)
        .all()
    )
    results = []
    for r in rows:
        meta = json.loads(r.metadata_json)
        if crop_filter and meta.get("crop", "General") not in ("General", crop_filter):
            continue
        results.append(
            {
                "chunk_id": r.id,
                "title": r.title,
                "source": r.source,
                "content": r.content,
                "score": round(max(0.0, 1.0 - float(r.distance)), 4),
            }
        )
        if len(results) >= top_k:
            break
    return results
