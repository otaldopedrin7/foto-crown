"""Valida os três projetos e a distribuição estática sem publicar arquivos."""
import subprocess
import sys
import tempfile
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent


def run(directory, *command):
    subprocess.run(command, cwd=ROOT / directory, check=True)


def verify():
    run("atende", "node", "scripts/check.js")
    run("atende", "node", "--test", "tests/domain.test.js", "tests/api.test.js")
    run("pulso", "node", "--test", "tests/detector.test.js")
    run("nexo", sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests")
    for project in ("nexo", "pulso", "portfolio-web"):
        for file in (ROOT / project).rglob("*.js"):
            run(project, "node", "--check", str(file))
    with tempfile.TemporaryDirectory() as tmp:
        run(".", sys.executable, "suite.py", tmp)
        dist = Path(tmp)
        home = (dist / "index.html").read_text(encoding="utf-8")
        for app in ("atende", "nexo", "pulso"):
            assert f'href="./{app}/"' in home
            assert f'href="./{app}.zip"' in home
            assert "data-suite" in (dist / app / "index.html").read_text(encoding="utf-8")
            with ZipFile(dist / f"{app}.zip") as archive:
                assert archive.testzip() is None
                assert f"{app}/README.md" in archive.namelist()
                assert all(name.startswith(f"{app}/") for name in archive.namelist())
    print("Verificação concluída. Distribuição e arquivos dos três projetos conferidos.")


if __name__ == "__main__":
    verify()
