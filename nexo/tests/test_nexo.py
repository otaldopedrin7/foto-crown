import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from nexo import analyze, cycles, impact


class AnalyzerTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def file(self, name, code):
        path = self.root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(code, encoding="utf-8")

    def test_never_executes_or_serializes_source(self):
        self.file("a.py", "raise RuntimeError('SEGREDO_DO_TESTE')")
        self.file("b.py", "import os, a as x")
        result = analyze(self.root)
        self.assertEqual(result["modules"], {"a": [], "b": ["a"]})
        self.assertNotIn("SEGREDO_DO_TESTE", json.dumps(result))

    def test_packages_and_nested_imports(self):
        self.file("pkg/__init__.py", "")
        self.file("pkg/service.py", "from . import data")
        self.file("pkg/data.py", "from pkg.service import foo")
        self.file("pkg/routes/user.py", "from .. import data")
        report = analyze(self.root)
        self.assertEqual(report["cycles"], [["pkg.data", "pkg.service"]])
        self.assertEqual(report["modules"]["pkg.routes.user"], ["pkg.data"])

    def test_indirect_impact_excludes_start(self):
        graph = {"a": {"b"}, "b": {"c"}, "c": {"b"}, "d": set()}
        self.assertEqual(impact(graph, "c"), ["a", "b"])
        with self.assertRaises(ValueError):
            impact(graph, "missing")

    def test_cycles_with_cross_edges_and_loop(self):
        graph = {"x": {"y"}, "y": {"x", "z"}, "z": {"z"}, "w": {"z"}}
        self.assertEqual(cycles(graph), [["x", "y"], ["z"]])

    def test_deep_graph_needs_no_recursion(self):
        graph = {str(i): {str(i + 1)} for i in range(1500)}
        graph["1500"] = set()
        self.assertEqual(cycles(graph), [])
        self.assertEqual(len(impact(graph, "1500")), 1500)

    def test_bad_source_is_reported(self):
        self.file("broken.py", "if")
        self.file(".venv/ignored.py", "if")
        report = analyze(self.root)
        self.assertEqual(report["warnings"], [{"module": "broken", "error": "SyntaxError"}])

    def test_example_reproducible(self):
        self.assertEqual(analyze(Path("sample")), json.loads(Path("public/sample.json").read_text()))

    def test_ci_exit_code(self):
        process = subprocess.run([sys.executable, "nexo.py", "sample", "--fail-on-cycle"],
                                 capture_output=True, text=True)
        self.assertEqual(process.returncode, 2)
        self.assertEqual(json.loads(process.stdout)["cycles"], [["nebula.events", "nebula.queue"]])


if __name__ == "__main__":
    unittest.main()
