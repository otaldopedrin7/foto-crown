"""Monta a demonstração estática das três ferramentas em um diretório escolhido."""
import shutil
import sys
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parent
output = Path(sys.argv[1] if len(sys.argv) > 1 else "dist").resolve()
if output == root or output.is_relative_to(root / "portfolio-web"):
    raise SystemExit("Escolha uma pasta de saída separada.")
output.mkdir(parents=True, exist_ok=True)
shutil.copytree(root / "portfolio-web", output, dirs_exist_ok=True)
for app in ("pulso", "nexo", "atende"):
    src = root / app
    destination = output / app
    if destination == src or destination.is_relative_to(src):
        raise SystemExit("Selecione um diretório de saída separado.")
    shutil.copytree(src / "public", destination, dirs_exist_ok=True)
    file = destination / "index.html"
    html = file.read_text(encoding="utf8").replace('<html lang="pt-BR"', '<html lang="pt-BR" data-suite')
    file.write_text(html, encoding="utf8")
    with zipfile.ZipFile(output / (app + ".zip"), "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(src.rglob("*")):
            if path.is_file() and not path.is_symlink() and (path.name == ".gitignore" or path.suffix in {
                ".js", ".html", ".css", ".json", ".csv", ".md", ".py", ".svg", ".yml"
            }) and not {"node_modules", "data", "dist", ".git", ".venv", "__pycache__"}.intersection(path.parts):
                archive.write(path, path.relative_to(root))
