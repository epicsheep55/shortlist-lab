"""Run with python -m shortlist from the repository root."""

import argparse
from pathlib import Path

from .server import LocalServer


def main():
    parser = argparse.ArgumentParser(description="Run Shortlist Lab locally")
    parser.add_argument("--port", type=int, default=8311, help="Loopback port (default 8311)")
    parser.add_argument(
        "--data-dir", type=Path, default=Path(".shortlist"), help="Directory for local databases"
    )
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("choose a port from 1 through 65535")
    with LocalServer(args.port, args.data_dir) as server:
        print(f"Shortlist Lab  http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
