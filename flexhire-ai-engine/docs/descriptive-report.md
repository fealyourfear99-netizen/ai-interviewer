# Descriptive evaluation checks

Groq GPT-OSS 120B matched 993 of 1,040 reference labels (95.48%). The target was above 90% overall. Run `python score_descriptive.py` from the engine directory with the project environment to reproduce the counts offline.

| Expected | Rated strong | Rated partial | Rated incorrect | Agreement |
| --- | ---: | ---: | ---: | ---: |
| Strong | 405 | 8 | 3 | 97.36% |
| Partial | 0 | 196 | 12 | 94.23% |
| Incorrect | 1 | 23 | 392 | 94.23% |

The 26 English questions each have 40 synthetic answers built from combinations of pre-labelled clauses. Each request carried one question and 40 shuffled answers without labels. Related answers share wording, so these observations are correlated. The test measures the shared rubric in grouped calls. It cannot establish accuracy on real interviews, other languages, follow-up selection, or final hiring decisions.

Bug reproduction and regression testing had 25 matches out of 40. Numeric averaging had 32 and SQL grouping had 33. One incorrect answer received a strong label. Retain human review, especially for ambiguous explanations.

## Individual check

The separate controller check uses 15 fixed answers across five additional questions. The initial run and replay each matched 12 of 15. A privacy check suppressed all three answers containing the technical term “address space”. After narrowing the filter, 15 of 15 matched. The median was 657 ms and the maximum was 1,281 ms. These timings exclude browser, gateway, storage and voice playback. The same cases were reused after the fix.

The saved results predate the final provider retry adjustment. Controlled rejection and production preview checks are recorded separately in the project tree. Use independent, human-labelled answers before making claims about candidate populations.
