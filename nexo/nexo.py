#!/usr/bin/env python3
"""Mapeia imports estáticos de Python sem carregar os módulos do projeto."""
from __future__ import annotations

import argparse
import ast
import json
import os
import sys
import tokenize
from pathlib import Path

IGNORED = {"venv", "env", "dist", "build", "__pycache__", "node_modules", "site-packages"}
MAX_MODULES = 2000


def sources(root: Path) -> dict[str, Path]:
    modules = {}
    for current, dirs, files in os.walk(root, followlinks=False):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d not in IGNORED)
        for filename in sorted(files):
            path = Path(current, filename)
            if not filename.endswith(".py") or path.is_symlink() or filename.startswith("."):
                continue
            parts = path.relative_to(root).with_suffix("").parts
            name = ".".join(parts[:-1] if parts[-1] == "__init__" else parts)
            if not name:
                continue
            if name in modules:
                raise ValueError(f"Nome de módulo ambíguo: {name}")
            if len(modules) >= MAX_MODULES:
                raise ValueError("Use um diretório com até 2.000 módulos.")
            modules[name] = path
    return modules


def references(module: str, path: Path, known: set[str]) -> set[str]:
    if path.stat().st_size > 1_000_000:
        raise ValueError(f"Arquivo maior que 1 MB: {module}")
    with tokenize.open(path) as source:
        tree = ast.parse(source.read(), filename=path.name)
    package = module.split(".")
    if path.name != "__init__.py":
        package.pop()
    imports = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            imports.update(alias.name for alias in node.names if alias.name in known)
        elif isinstance(node, ast.ImportFrom):
            if node.level > len(package):
                continue
            prefix = package[:len(package) - node.level + 1] if node.level else []
            base = ".".join(prefix + ([node.module] if node.module else []))
            for alias in node.names:
                candidate = ".".join(filter(None, (base, alias.name)))
                if candidate in known:
                    imports.add(candidate)
                elif base in known:
                    imports.add(base)
    return imports


def reverse_edges(graph: dict[str, set[str]]) -> dict[str, set[str]]:
    reverse = {name: set() for name in graph}
    for source, targets in graph.items():
        for target in targets:
            reverse[target].add(source)
    return reverse


def cycles(graph: dict[str, set[str]]) -> list[list[str]]:
    """Componentes fortes pelo algoritmo iterativo de Kosaraju, incluindo laços."""
    reverse = reverse_edges(graph)
    visited, order = set(), []
    for root in graph:
        stack = [(root, False)]
        while stack:
            node, returning = stack.pop()
            if returning:
                order.append(node)
            elif node not in visited:
                visited.add(node)
                stack.append((node, True))
                stack.extend((child, False) for child in graph[node] if child not in visited)
    visited.clear()
    groups = []
    for root in reversed(order):
        if root in visited:
            continue
        group, pending = set(), [root]
        while pending:
            node = pending.pop()
            if node in visited:
                continue
            visited.add(node)
            group.add(node)
            pending.extend(reverse[node] - visited)
        if len(group) > 1 or root in graph[root]:
            groups.append(sorted(group))
    return sorted(groups)


def impact(graph: dict[str, set[str]], module: str) -> list[str]:
    if module not in graph:
        raise ValueError(f"Módulo não encontrado: {module}")
    reverse = reverse_edges(graph)
    seen, stack = {module}, [module]
    while stack:
        users = reverse[stack.pop()] - seen
        seen.update(users)
        stack.extend(users)
    return sorted(seen - {module})


def analyze(root: Path) -> dict:
    if not root.is_dir():
        raise ValueError("Indique o diretório que funciona como raiz dos imports.")
    paths = sources(root)
    if not paths:
        raise ValueError("Nenhum módulo Python encontrado.")
    known = set(paths)
    graph, warnings = {}, []
    for name, path in sorted(paths.items()):
        try:
            graph[name] = references(name, path, known)
        except (SyntaxError, ValueError, UnicodeError, OSError, RecursionError) as exc:
            warnings.append({"module": name, "error": type(exc).__name__})
            graph[name] = set()
    return {"version": 1, "modules": {k: sorted(v) for k, v in graph.items()},
            "cycles": cycles(graph), "warnings": warnings}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", type=Path, help="Raiz de imports, por exemplo src/")
    parser.add_argument("-o", "--output", type=Path, help="Destino JSON (padrão: stdout)")
    parser.add_argument("--impact", metavar="MODULO", help="Liste os módulos dependentes")
    parser.add_argument("--fail-on-cycle", action="store_true", help="Retorne código 2 se houver ciclos")
    args = parser.parse_args()
    try:
        result = analyze(args.root.resolve())
        if args.impact:
            graph = {k: set(v) for k, v in result["modules"].items()}
            result["impact"] = {args.impact: impact(graph, args.impact)}
        data = json.dumps(result, ensure_ascii=False, indent=2) + "\n"
        if args.output:
            if args.output.suffix.lower() != ".json" or args.output.is_symlink():
                raise ValueError("Escolha um arquivo .json regular.")
            args.output.write_text(data, encoding="utf-8")
        else:
            sys.stdout.write(data)
        if result["warnings"]:
            return 1
        return 2 if args.fail_on_cycle and result["cycles"] else 0
    except (OSError, ValueError) as exc:
        print(f"nexo: {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
