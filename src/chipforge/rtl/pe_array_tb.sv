module pe_array_tb #(
    parameter int ROWS = 4,
    parameter int COLS = 4
);
  logic clk = 0, clear = 0, en = 0;
  logic [ROWS*8-1:0] a_in;
  logic [COLS*8-1:0] b_in;
  logic [ROWS*COLS*32-1:0] acc;
  logic [31:0] want;
  logic [7:0] lane;
  integer fd, tile_bad, steps, cycles, want_cycles, total, bad, i, j, s, n;
  localparam int BYTES_PER_CYCLE = 8;
  integer remaining, want_total;
  logic [ROWS*COLS*32-1:0] held;
  string path;

  pe_array #(.ROWS(ROWS), .COLS(COLS)) dut (.*);

  always #1 clk = ~clk;

  initial begin
    if (!$value$plusargs("vectors=%s", path)) $fatal(1, "missing +vectors");
    fd = $fopen(path, "r");
    if (fd == 0) $fatal(1, "cannot open vectors");
    total = 0;
    bad = 0;
    while ($fscanf(fd, "%h", steps) == 1) begin
      @(negedge clk) clear = 1;
      @(negedge clk) clear = 0;
      cycles = 1;
      for (s = 0; s < steps; s++) begin
        n = 0;
        for (i = 0; i < ROWS; i++) begin
          n += $fscanf(fd, "%h", lane);
          a_in[i*8 +: 8] = lane;
        end
        for (j = 0; j < COLS; j++) begin
          n += $fscanf(fd, "%h", lane);
          b_in[j*8 +: 8] = lane;
        end
        en = 1;
        @(negedge clk);
        cycles = cycles + 1;
      end
      en = 0;
      total = total + 1;
      tile_bad = 0;
      for (i = 0; i < ROWS; i++)
        for (j = 0; j < COLS; j++) begin
          n = $fscanf(fd, "%h", want);
          if (acc[(i*COLS+j)*32 +: 32] !== want) begin
            tile_bad = 1;
            $display("MISMATCH tile=%0d pe=%0d,%0d rtl=%0d ref=%0d", total, i, j, $signed(acc[(i*COLS+j)*32 +: 32]),
                     $signed(want));
          end
        end
      n = $fscanf(fd, "%h", want_cycles);
      if (cycles != want_cycles) begin
        tile_bad = 1;
        $display("CYCLES tile=%0d rtl=%0d ref=%0d", total, cycles, want_cycles);
      end
      if ($fscanf(fd, "%h %h", remaining, want_total) != 2 || remaining <= 0)
        $fatal(1, "invalid load record");
      held = acc;
      a_in = '1;
      b_in = '1;
      while (remaining > 0) begin
        @(negedge clk);
        cycles++;
        remaining -= BYTES_PER_CYCLE;
        if (acc !== held) tile_bad = 1;
      end
      if (cycles != want_total) begin
        tile_bad = 1;
        $display("TOTAL tile=%0d rtl=%0d ref=%0d", total, cycles, want_total);
      end
      bad = bad + tile_bad;
    end
    $display("RESULT total=%0d mismatches=%0d", total, bad);
    $finish;
  end
endmodule
