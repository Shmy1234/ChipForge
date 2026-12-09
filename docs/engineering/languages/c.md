# C

Used by: Chronos, ChipForge (primary: matching engine core, reference inference runtime, drivers).

## Toolchain
| Purpose | Tool | Setting |
|---|---|---|
| Standard | C17 (`CMAKE_C_STANDARD 17`, extensions off) | |
| Build | CMake with presets (`CMakePresets.json`), Ninja | `debug`, `release`, `asan` presets |
| Compilers | GCC and Clang both in CI | `-Wall -Wextra -Wpedantic -Wconversion -Wshadow -Werror` |
| Format | `clang-format --dry-run --Werror` | repo `.clang-format`, column limit 100 |
| Static analysis | `clang-tidy` (`bugprone-*`, `cert-*`, `clang-analyzer-*`, `readability-function-size`), `cppcheck` | warnings as errors |
| Sanitizers | AddressSanitizer + UndefinedBehaviorSanitizer on the test preset | every test run in CI |
| Tests | CTest running a small test harness (for example Unity or plain assert-based executables) | |
| Fuzzing | libFuzzer targets for parsers and decoders | |

`verify` builds and runs CTest when `CMakeLists.txt` exists.

## Design idioms
- Encapsulation with opaque types: the header declares `typedef struct order_book order_book;` and functions; the struct lives in the `.c` file.
- Interfaces as structs of function pointers (a vtable) passed explicitly; this is how dependency inversion and substitution work in C.
- One module per responsibility, `module_verb_object` naming, `static` for everything not in the header.
- Errors: functions return an `enum status`; results go through out-parameters; every return value is checked.
- Ownership is explicit in names (`_create`/`_destroy`, `_borrow`); one allocator per module, injectable for tests.
- Fixed-width integer types; fixed-point arithmetic for prices (Chronos); no floating point in matching logic.
- Deterministic: no hidden time or randomness; pass a clock and an RNG state.

## Avoid
Undefined behaviour (signed overflow, aliasing violations, out-of-bounds), `gets`/`strcpy`/`sprintf` (use bounded versions), global mutable state, macros where an inline function works, comments. License headers with `SPDX-License-Identifier` are allowed.

## Sources
ISO/IEC 9899:2018, SEI CERT C Coding Standard, Clang sanitizer and clang-tidy docs, CMake presets docs.
