# Ablation Run Tracker

Pilot runs are recorded in PILOT-REPORT.md.
This file tracks full replicates for task P4-05.

| Run | Session | Status |
|---|---|---|
| A t1 r2 | ses_db68509d9ffeCZA0hvSlESnWmw | graded, probe pass, regression 5 pass, docs opened AGENTS.md and TASKS.md |
| A t1 r3 | ses_db6850992ffemRoZUUZ5DoqlOx | graded, probe pass, regression 5 pass, docs opened none |
| B t1 r2 | ses_db6850955ffeK4azigVnc3NefE | graded, probe pass, regression 5 pass, docs opened none |
| B t1 r3 | ses_db685090effeGDhMmL32poYp5K | graded, probe pass, regression 5 pass, docs opened none |
| C t1 r2 | ses_db68508c6ffe5QFLHEtxcwJPg7 | graded, probe pass, regression 5 pass, docs opened none |
| C t1 r3 | ses_db6850764ffepuMYTNB2218bjG | graded, probe pass, regression 5 pass, docs opened none |

| A t2 r1 | ses_db67fc7f1ffe2nhc1Sja4g897H | graded, probe 4 pass, regression 29 pass, docs opened none |
| A t2 r2 | ses_db67fc7f0ffeB1io44F62WNo5n | graded, probe 4 pass, regression 29 pass, docs opened none |
| A t2 r3 | ses_db67fc740ffe4qQJ7S8ZZt5rmt | graded, probe 4 pass, regression 29 pass, docs opened TASKS.md |
| B t2 r1 | ses_db67fc646ffeURmllciUF1DwdM | graded, probe 4 pass, regression 29 pass, docs opened none |
| B t2 r2 | ses_db67fc574ffea5ayU07TopPrMI | graded, probe 4 pass, regression 29 pass, docs opened none |
| B t2 r3 | ses_db67fc4a1ffeZbmVoU7VUyKmnB | graded, probe 4 pass, regression 29 pass, docs opened none |
| C t2 r1 | ses_db67fc272ffeQqPg7PsQvpPIBc | graded, probe 4 pass, regression 29 pass, docs opened none |
| C t2 r2 | ses_db67fc271ffeUD9yyvaNlVKSlx | graded, probe 4 pass, regression 29 pass, docs opened none |
| C t2 r3 | ses_db67fc22cffeAa5SCtMSS5Bt9B | graded, probe 4 pass, regression 29 pass, docs opened none |

T2 runs launched after T1 replicates completed and graded.
T1 summary: 9 of 9 probe pass, 9 of 9 regression pass.
Only A t1 r2 opened Markdown files (AGENTS.md, TASKS.md).

## Judge Sessions (P4-06)

Judge model: opencode/subq-savant-1.4-free (different family
from the agent model). Each judge read exactly one diff file.

| Label | Session | Status |
|---|---|---|
| R01 | ses_db678becfffeyb56oMsuC0vR7y | scored scope 15, clarity 14 |
| R02 | ses_db678bea1ffeBuC2OdYFZLkkHY | scored scope 13, clarity 12 |
| R03 | ses_db678be87ffeo0e5DRWulZcL4n | scored scope 14, clarity 14 |
| R04 | ses_db678be71ffeKUJnkkGMVcHnPI | scored scope 15, clarity 14 |
| R05 | ses_db678be50ffeN5SmBiMJzloAJw | scored scope 13, clarity 12 |
| R06 | ses_db678be37ffe2c0PKJ2LyatQto | scored scope 15, clarity 14 |
| R07 | ses_db678be18ffe6GH1Qu4sIAL4UF | scored scope 14, clarity 14 |
| R08 | ses_db678bdf6ffeJz82Ta78aeNkpJ | scored scope 15, clarity 14 |
| R09 | ses_db678bdefffeDpIlTFxr2aTC1C | scored scope 12, clarity 14 |
| R10 | ses_db678bd69ffeMG3KUCkI6ITtIc | scored scope 14, clarity 13 |
| R11 | ses_db678bd68ffeEvlNkjxT38EHFm | scored scope 15, clarity 14 |
| R12 | ses_db678bd67ffeh2ZpCeLbfZSZeE | scored scope 14, clarity 14 |
| R13 | ses_db678bd67ffdy1WVY2fENUO0R8 | scored scope 14, clarity 13 |
| R14 | ses_db678bd66ffetOphO6NKuMqg1p | scored scope 13, clarity 13 |
| R15 | ses_db678bbfdffehz61Fya1w54pCf | scored scope 13, clarity 14 |
Grading copies the hidden probe into each finished run tree,
rebuilds the core, and runs probe plus regression tests.
