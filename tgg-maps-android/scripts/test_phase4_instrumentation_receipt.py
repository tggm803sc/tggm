import tempfile
import unittest
from pathlib import Path
from phase4_instrumentation_receipt import collect, CLASS

def xml(n, failures=0):
    cases = "".join(f'<testcase classname="{CLASS}" name="test{i}"/>' for i in range(n))
    return f'<testsuite tests="{n}" failures="{failures}" errors="0" skipped="0">{cases}</testsuite>'

class InstrumentationReceiptTests(unittest.TestCase):
    def test_fresh_pass_and_ignore_old_and_jvm(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            for path, data in [
                ("receipts/instrumentation/TEST-old.xml", xml(4)),
                ("app/build/test-results/TEST-jvm.xml", xml(10)),
                ("app/build/outputs/androidTest-results/connected/debug/TEST-current.xml", xml(6)),
            ]:
                p = base / path
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(data)
            result = collect(base / "app/build", base / "fresh")
            self.assertEqual(result["status"], "PASS")
            self.assertEqual(result["tests"], 6)
            self.assertEqual(len(result["reports"]), 1)

    def test_missing_short_failed_and_duplicate_are_not_pass(self):
        with tempfile.TemporaryDirectory() as tmp:
            base = Path(tmp)
            build = base / "build"
            d = build / "outputs/androidTest-results"
            d.mkdir(parents=True)
            self.assertEqual(collect(build, base / "empty")["status"], "FAIL")
            (d / "TEST-one.xml").write_text(xml(4))
            (d / "TEST-duplicate.xml").write_text(xml(4))
            self.assertEqual(collect(build, base / "short")["status"], "FAIL")
            (d / "TEST-one.xml").write_text(xml(6, failures=1))
            self.assertEqual(collect(build, base / "failed")["status"], "FAIL")

if __name__ == "__main__":
    unittest.main()
