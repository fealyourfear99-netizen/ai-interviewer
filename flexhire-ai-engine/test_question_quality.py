"""Deterministic recruiter review checks. No network, candidate records or model keys."""

import unittest
from unittest.mock import patch

from fastapi import HTTPException

from engine import question_quality as qa


class QualityTests(unittest.TestCase):
    def draft(self, **changes):
        fields = dict(role="Backend developer", skills=["SQL"], budget=5, count=1)
        return qa.Draft(**(fields | changes))

    def test_jd_and_role_filter_resume_claims(self):
        plan = qa.outline(
            self.draft(
                skills=[],
                description="Requirements: SQL, Python and APIs.\nOptional: Docker",
                resumeSkills=["Docker", "SQL", "React", "API"],
            )
        )
        self.assertEqual(plan["skills"], ["SQL", "Python", "APIs"])
        self.assertEqual(plan["resumeOverlap"], ["SQL", "APIs"])
        self.assertEqual(
            qa.outline(self.draft(role="Junior developer"))["level"], "easy"
        )

    def test_six_questions_have_distinct_work_and_exact_budget(self):
        req = self.draft(
            count=6,
            budget=31,
            company="We process refunds on late deliveries.",
            skills=["SQL", "API", "Communication"],
            experience="5+ years",
            mode="written",
        )
        rows = qa.build(req)
        self.assertEqual(len(rows), 6)
        self.assertEqual(sum(row["minutes"] for row in rows), 31)
        self.assertIn("refund ledger", rows[0]["expectedAnswer"])
        self.assertIn("idempotency", rows[1]["expectedAnswer"])
        self.assertIn("customer", rows[2]["text"])
        for row in rows:
            self.assertEqual(row["difficulty"], "hard")
            self.assertEqual(row["mode"], "written")
            self.assertEqual(sum(part["points"] for part in row["rubric"]), 15)
        report = qa.inspect_draft(qa.Review(**req.model_dump(), items=rows))
        self.assertEqual(report["missing"], [])
        self.assertFalse(any(r["flags"] for r in report["rows"]))

    def test_flags_exclude_preamble_and_do_not_count_unrated_as_relevant(self):
        item = dict(
            text="SQL team\nHow would you resolve the issue?", minutes=1, mode="repo"
        )
        review = qa.Review(
            role="Analyst",
            company="SQL team",
            skills=["SQL"],
            items=[
                item,
                dict(item, feedback="unclear"),
                dict(item, text="What is your age?"),
            ],
        )
        result = qa.inspect_draft(review)
        self.assertEqual(result["missing"], ["SQL"])
        self.assertEqual((result["reviewed"], result["relevant"]), (1, 0))
        flags = " ".join(result["rows"][1]["flags"])
        for word in ("Similar", "level", "time", "scoring"):
            self.assertIn(word, flags)
        self.assertIn("personal", " ".join(result["rows"][2]["flags"]))

    def test_invalid_config_does_not_call_model(self):
        with patch.object(qa, "generate") as model:
            for values in [
                dict(company="Tell us your age"),
                dict(skills=["SQL", "React"]),
                dict(description="Contact qa@example.org"),
                dict(count=6, budget=5),
            ]:
                with self.assertRaises(HTTPException) as e:
                    qa.build(self.draft(ai=True, **values))
                self.assertEqual(e.exception.status_code, 422)
            model.assert_not_called()

    def test_unavailable_ai_does_not_claim_review(self):
        with patch.object(qa, "provider", return_value="Manual"):
            with self.assertRaises(HTTPException) as e:
                qa.build(self.draft(ai=True))
            self.assertEqual(e.exception.status_code, 503)

    def test_critic_and_library_fallback(self):
        for accepted in [True, False]:
            calls = []

            def model(prompt, data, schema, limit, temperature):
                calls.append(data)
                if "questions" in data:
                    return {
                        "reviews": [
                            {
                                "index": 0,
                                "pass": accepted,
                                "reasons": [],
                                "fix": "Check the plan",
                            }
                        ]
                    }
                return {
                    "questions": [
                        dict(
                            text="How would you investigate a slow SQL query after a release?",
                            expectedPoints=["Inspect plan", "Check statistics"],
                            followUps=["What would you measure next?"],
                        )
                    ]
                }

            with (
                patch.object(qa, "provider", return_value="Test"),
                patch.object(qa, "generate", model),
            ):
                row = qa.build(self.draft(ai=True, company="Ordering system"))[0]
            self.assertIn("Ordering system", calls[1]["request"])
            self.assertEqual(
                row["source"], "AI · reviewed" if accepted else "Scenario library"
            )
            self.assertEqual(len(calls), 2 if accepted else 6)

    def test_approval_rejects_sensitive_question(self):
        from app import Plan, approve

        draft = self.draft()
        question = qa.build(draft)[0]
        question["text"] = "What is your marital status?"
        with self.assertRaises(HTTPException) as e:
            approve(Plan(role=draft.role, count=1, items=[question]))
        self.assertEqual(e.exception.status_code, 422)
        self.assertIn("personal", e.exception.detail)
