import json
import unittest
from phase4_device_evidence import collect, CHECKS

class EvidenceTests(unittest.TestCase):
    def test_no_device(self):
        receipt = collect(runner=lambda *_: None)
        self.assertFalse(receipt["device_connected"])
        self.assertEqual(set(receipt["checks"]), set(CHECKS))
        self.assertTrue(all(item["status"] == "NOT_TESTED" for item in receipt["checks"].values()))

    def test_metadata_with_emulator_and_private_fields(self):
        values = {
            ("get-state",): "device",
            ("shell", "getprop", "ro.kernel.qemu"): "1",
            ("shell", "getprop", "ro.boot.qemu"): "",
            ("shell", "getprop", "ro.build.version.sdk"): "35",
            ("shell", "cat", "/proc/meminfo"): "MemTotal: 1502836 kB\nOther: 234",
            ("shell", "dumpsys", "package", "com.tgg.maps"): "  versionCode=2 minSdk=26\n  versionName=2027.2.0\n  secret=DO_NOT_COPY",
            ("shell", "dumpsys", "battery"): "  level: 56\n  USB powered: true",
        }
        receipt = collect("PRIVATE_SERIAL", lambda _, *args: values.get(args))
        self.assertEqual(receipt["device_kind"], "emulator")
        self.assertEqual(receipt["ram_kib"], 1502836)
        self.assertEqual(receipt["app_version_code"], 2)
        self.assertEqual(receipt["app_version_name"], "2027.2.0")
        self.assertEqual(receipt["battery_percent"], 56)
        self.assertTrue(receipt["battery_is_charging"])
        self.assertNotIn("DO_NOT_COPY", json.dumps(receipt))
        self.assertNotIn("PRIVATE_SERIAL", json.dumps(receipt))
        self.assertTrue(all(item["status"] == "NOT_TESTED" for item in receipt["checks"].values()))

    def test_no_emulator_signal_does_not_certify_hardware(self):
        receipt = collect(runner=lambda _, *args: "device" if args == ("get-state",) else None)
        self.assertEqual(receipt["device_kind"], "unconfirmed-hardware")
        self.assertEqual(receipt["checks"]["physical_phone"]["status"], "NOT_TESTED")
        self.assertIsNone(receipt["battery_is_charging"])

if __name__ == "__main__":
    unittest.main()
