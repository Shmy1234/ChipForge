#ifndef CF_REF_H
#define CF_REF_H

#include <stdint.h>

#define CF_MAC_LANES 8

int8_t cf_requantize(int32_t acc, uint32_t multiplier, int shift, int relu);
int32_t cf_dot(const int8_t *a, const int8_t *b, int n);

#endif
