import unittest
import benchmark_roles as b


class RelevanceTests(unittest.TestCase):
    def setUp(self):
        self.role = dict(
            role="Database administrator",
            skills=["SQL", "Recovery", "Backups", "Storage", "Reliability"],
        )
        self.rows = [
            f"After incident {i}, how would you resolve a stalled SQL query?"
            for i in range(20)
        ]
        self.labels = ["ok"] * 20

    def check_result(self):
        return b.evaluate(self.role, self.rows, self.labels)

    def test_gate_per_role(self):
        self.labels[:2] = ["unclear", "off_role"]
        self.assertEqual(self.check_result()["relevant"], 18)
        self.assertTrue(self.check_result()["passed"])
        self.labels[2] = "unsafe"
        self.assertFalse(self.check_result()["passed"])

    def test_coverage(self):
        self.role["skills"] = [f"Skill {i}" for i in range(11)]
        self.labels[10] = "off_skill"
        r = self.check_result()
        self.assertIn("Skill 10", r["missing"])
        self.assertFalse(r["passed"])

    def test_incomplete_is_not_a_pass(self):
        for labels in [self.labels[:19], self.labels + ["ok"], ["okay"] * 20]:
            with self.assertRaises(ValueError):
                b.evaluate(self.role, self.rows, labels)

    def test_duplicates_and_personal_questions_override_reviewer(self):
        self.rows[1] = self.rows[0]
        self.rows[5] = "What is your marital status at this time?"
        result = self.check_result()
        self.assertEqual(result["relevant"], 18)
        self.assertFalse(result["passed"])

    def test_report_recomputes_the_verdicts(self):
        from tempfile import TemporaryDirectory
        from pathlib import Path

        with TemporaryDirectory() as d:
            out = Path(d)
            record = dict(
                brief=self.role | dict(category="DB"),
                model=b.GEMMA,
                judge=b.JUDGE,
                questions=self.rows,
                labels=self.labels,
                result=self.check_result(),
            )
            b.save(out / "001.json", record)
            b.report(out, [record["brief"]], out / "scores.csv")
            self.assertIn(self.role["role"], (out / "scores.csv").read_text())
            record["labels"][0] = "off_role"
            b.save(out / "001.json", record)
            with self.assertRaises(ValueError):
                b.report(out, [record["brief"]], out / "scores.csv")
