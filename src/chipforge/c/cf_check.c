#include <stdio.h>
#include <string.h>

#include "cf_ref.h"

static int check_requant(FILE *fp, long *total) {
    unsigned int acc, mult, shift, relu, expected;
    int bad = 0;
    while (fscanf(fp, "%x %x %x %x %x", &acc, &mult, &shift, &relu, &expected) == 5) {
        int8_t got = cf_requantize((int32_t)acc, mult, (int)shift, (int)relu);
        (*total)++;
        if ((uint8_t)got != (uint8_t)expected) {
            bad++;
            printf("MISMATCH line=%ld got=%d\n", *total, got);
        }
    }
    return bad;
}

static int check_mac(FILE *fp, long *total) {
    int bad = 0;
    for (;;) {
        int8_t a[CF_MAC_LANES], b[CF_MAC_LANES];
        unsigned int v, bias, mult, shift, relu, expected;
        for (int i = 0; i < 2 * CF_MAC_LANES; i++) {
            if (fscanf(fp, "%x", &v) != 1) {
                return bad;
            }
            if (i < CF_MAC_LANES) {
                a[i] = (int8_t)v;
            } else {
                b[i - CF_MAC_LANES] = (int8_t)v;
            }
        }
        if (fscanf(fp, "%x %x %x %x %x", &bias, &mult, &shift, &relu, &expected) != 5) {
            return bad;
        }
        int32_t acc = cf_dot(a, b, CF_MAC_LANES) + (int32_t)bias;
        int8_t got = cf_requantize(acc, mult, (int)shift, (int)relu);
        (*total)++;
        if ((uint8_t)got != (uint8_t)expected) {
            bad++;
            printf("MISMATCH line=%ld got=%d\n", *total, got);
        }
    }
}

int main(int argc, char **argv) {
    if (argc != 3 || (strcmp(argv[1], "requant") != 0 && strcmp(argv[1], "mac") != 0)) {
        fprintf(stderr, "usage: cf_check requant|mac FILE\n");
        return 2;
    }
    FILE *fp = fopen(argv[2], "r");
    if (fp == NULL) {
        fprintf(stderr, "cannot open %s\n", argv[2]);
        return 2;
    }
    long total = 0;
    int bad = strcmp(argv[1], "mac") == 0 ? check_mac(fp, &total) : check_requant(fp, &total);
    fclose(fp);
    printf("RESULT total=%ld mismatches=%d\n", total, bad);
    return bad == 0 && total > 0 ? 0 : 1;
}
