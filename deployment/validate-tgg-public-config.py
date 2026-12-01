#!/usr/bin/env python3
"""Validate TGG Edge public hostnames before production build or container start."""
import argparse
import json
import re
import socket
import sys
from urllib.parse import urlparse

HOST = re.compile(r"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$")
ALLOWED_PROJECTS = {"tgg-os", "tgg-world"}


def validate(domains, host_map_raw, cors_raw, check_dns=False, connect_domain=''):
    hosts = [item.strip().lower() for item in domains.split(",") if item.strip()]
    if not hosts:
        raise ValueError("At least one public hostname is required")
    if len(set(hosts)) != len(hosts):
        raise ValueError("TGG_DEPLOY_DOMAINS contains duplicate hostnames")
    for host in hosts:
        if not HOST.fullmatch(host):
            raise ValueError(f"Invalid public hostname: {host}")
    connect_host = connect_domain.strip().lower()
    if connect_host:
        if not HOST.fullmatch(connect_host):
            raise ValueError(f'Invalid TGG CONNECT hostname: {connect_host}')
        if connect_host not in hosts:
            raise ValueError('TGG_CONNECT_DOMAIN must also appear in TGG_DEPLOY_DOMAINS')
    try:
        host_map = json.loads(host_map_raw) if host_map_raw else {}
    except json.JSONDecodeError as error:
        raise ValueError(f"TGG_DEPLOY_HOST_MAP is not valid JSON: {error.msg}") from error
    if not isinstance(host_map, dict):
        raise ValueError("TGG_DEPLOY_HOST_MAP must be a JSON object")
    for host, project in host_map.items():
        if host == connect_host:
            raise ValueError('TGG CONNECT hostname is routed to its API service, not a Deploy project')
        if host not in hosts:
            raise ValueError(f"Mapped hostname is missing from TGG_DEPLOY_DOMAINS: {host}")
        if project not in ALLOWED_PROJECTS:
            raise ValueError(f"Unsupported TGG project for {host}: {project}")
    origins = {item.strip().rstrip("/") for item in cors_raw.split(",") if item.strip()}
    for host in hosts:
        if host_map.get(host) == "tgg-os" and f"https://{host}" not in origins:
            raise ValueError(f"TGG Hub origin https://{host} must be included in TGG_DEPLOY_CORS_ORIGINS")
        if check_dns:
            try:
                socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
            except OSError as error:
                raise ValueError(f"DNS does not resolve {host}; configure its A/AAAA record before deployment") from error
    for origin in origins:
        parsed = urlparse(origin)
        if parsed.scheme != "https" or not parsed.netloc or parsed.path or parsed.query or parsed.fragment:
            raise ValueError(f"Public TGG CORS origins must be exact HTTPS origins: {origin}")
    return {"ok": True, "hostnames": hosts, "connectHost": connect_host or None, "mappedProjects": host_map, "corsOrigins": sorted(origins)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--domains", required=True)
    parser.add_argument("--host-map", default="")
    parser.add_argument("--cors-origins", default="")
    parser.add_argument("--check-dns", action="store_true")
    parser.add_argument("--connect-domain", default="")
    args = parser.parse_args()
    try:
        print(json.dumps(validate(args.domains, args.host_map, args.cors_origins, args.check_dns, args.connect_domain), indent=2))
    except ValueError as error:
        print(f"TGG public deployment preflight failed: {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
