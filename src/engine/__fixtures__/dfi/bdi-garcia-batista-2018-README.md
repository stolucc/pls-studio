# García-Batista et al. (2018) BDI-II responses

`bdi-garcia-batista-2018.csv` holds the 21 BDI-II item responses (0–3) of the 1,040 respondents, taken unchanged
(the item columns only) from the data file S1 of:

García-Batista, Z. E., Guerra-Peña, K., Cano-Vindel, A., Herrera-Martínez, S. X., & Medrano, L. A. (2018). Validity
and reliability of the Beck Depression Inventory (BDI-II) in general and hospital population of Dominican Republic.
*PLOS ONE*, 13(6), e0199750. https://doi.org/10.1371/journal.pone.0199750

Data file: https://doi.org/10.1371/journal.pone.0199750.s001 (SPSS, sha256
92bdf90bdb5c079dca9d4a0fbbb244d9867098e364c6511e4d14bbdc24c4bc50), licensed CC BY 4.0
(https://creativecommons.org/licenses/by/4.0/), as the article.

McNeish & Wolf (2024, Structural Equation Modeling 31(5), Example 2) fit five factor structures to these data; the
test `src/rengine/mcneishWolf2024.webr.test.ts` checks the card's 3DFI cutoffs against their Table 3.
