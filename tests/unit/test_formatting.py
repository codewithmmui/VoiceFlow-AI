from dataclasses import dataclass
from datetime import date
from unittest import TestCase

from voiceflow.formatting import (
    apply_dictionary,
    deterministic,
    expand_snippet,
    preserves_anchors,
    word_count,
)


@dataclass
class Entry:
    trigger: str
    replacement: str


class FormattingTests(TestCase):
    def test_dictionary_replaces_complete_longest_phrase_once(self):
        entries = [Entry("API", "interface"), Entry("API key", "API credential")]
        self.assertEqual(
            apply_dictionary("API key, api and APIs", entries),
            "API credential, interface and APIs",
        )

    def test_snippet_requires_entire_phrase_and_expands_date(self):
        entries = [Entry("my date", "Today is {{date}}.")]
        self.assertEqual(expand_snippet("My date!", entries), f"Today is {date.today().isoformat()}.")
        self.assertIsNone(expand_snippet("Please type my date", entries))

    def test_developer_and_disabled_formatting_preserve_case_and_symbols(self):
        text = "npm run dev -- --port 3001"
        self.assertEqual(deterministic(text, "developer", "advanced"), text)
        self.assertEqual(deterministic(text, "smart", "off"), text)

    def test_cleanup_preserves_named_and_numeric_information(self):
        source = "Send Priya ₹499 on 2026-12-14 at sales@example.com."
        self.assertTrue(
            preserves_anchors(source, "Please send Priya ₹499 on 2026-12-14 at sales@example.com.")
        )
        for candidate in (
            "Send Priya ₹500 on 2026-12-14 at sales@example.com.",
            "Send Meera ₹499 on 2026-12-14 at sales@example.com.",
            "Send Priya ₹499 on 2026-12-14 at hello@example.com.",
        ):
            with self.subTest(candidate=candidate):
                self.assertFalse(preserves_anchors(source, candidate))

    def test_word_count_accepts_native_scripts(self):
        self.assertEqual(word_count("दो शब्द اور three! ..."), 4)
