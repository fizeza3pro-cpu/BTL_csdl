import argparse
import logging

from ..services.rag_ingestion import index_material
from ..services.rag_store import documents_to_index

log = logging.getLogger("rag-reindex")


def main():
    parser = argparse.ArgumentParser(description="Rebuild RAG indexes for active PDF materials.")
    parser.add_argument("--document-id", help="Reindex a single TaiLieuID.")
    args = parser.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")

    document_ids = [args.document_id] if args.document_id else documents_to_index()
    failures = []
    for document_id in document_ids:
        try:
            index_material(document_id, force=True)
        except Exception:
            failures.append(document_id)
            log.exception("Indexing failed for document %s", document_id)

    if failures:
        raise SystemExit(f"Failed to index {len(failures)} document(s): {', '.join(failures)}")
    log.info("Indexed %s document(s).", len(document_ids))


if __name__ == "__main__":
    main()
