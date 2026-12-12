#include "cf_ref.h"

static int64_t floor_shift(int64_t value, int shift) {
    if (value >= 0) {
        return value >> shift;
    }
    return -((-value - 1) >> shift) - 1;
}

int8_t cf_requantize(int32_t acc, uint32_t multiplier, int shift, int relu) {
    int64_t scaled = floor_shift((int64_t)acc * (int64_t)multiplier + ((int64_t)1 << (shift - 1)), shift);
    if (scaled > 127) {
        scaled = 127;
    } else if (scaled < -128) {
        scaled = -128;
    }
    if (relu && scaled < 0) {
        scaled = 0;
    }
    return (int8_t)scaled;
}

int32_t cf_dot(const int8_t *a, const int8_t *b, int n) {
    int32_t acc = 0;
    for (int i = 0; i < n; i++) {
        acc += (int32_t)a[i] * (int32_t)b[i];
    }
    return acc;
}
