# German language plugin integration fixture

This directory preserves the manifest and all 19 translation sections from the
legacy `tyravex.language.german` 1.0.0 package. It is a compatibility fixture, not
the current German language release. Legacy section names, including `Navbar`
and `servers`, are intentional and must retain their original case.

`../german-language.fixture.ts` builds the ZIP in memory from these tracked JSON
files. Tests do not need a ZIP in the ignored root `artifacts` directory, network
access, or a checkout of the plugins repository.
