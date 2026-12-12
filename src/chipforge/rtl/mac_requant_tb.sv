module mac_requant_tb;
  localparam int LANES = 8;
  logic clk = 0, clear, en, relu;
  logic signed [7:0] a, b, result;
  logic signed [31:0] bias, acc;
  logic [31:0] multiplier;
  logic [5:0] shift;
  logic [7:0] av [LANES], bv [LANES], expected;
  integer fd, n, total, bad, i;
  string path;

  mac_requant dut (.*);

  always #1 clk = ~clk;

  initial begin
    if (!$value$plusargs("vectors=%s", path)) $fatal(1, "missing +vectors");
    fd = $fopen(path, "r");
    if (fd == 0) $fatal(1, "cannot open vectors");
    total = 0;
    bad = 0;
    en = 0;
    clear = 0;
    while (!$feof(fd)) begin
      n = 0;
      for (i = 0; i < LANES; i++) n += $fscanf(fd, "%h", av[i]);
      for (i = 0; i < LANES; i++) n += $fscanf(fd, "%h", bv[i]);
      n += $fscanf(fd, "%h %h %h %h %h\n", bias, multiplier, shift, relu, expected);
      if (n == 2 * LANES + 5) begin
        @(negedge clk) clear = 1;
        @(negedge clk) clear = 0;
        for (i = 0; i < LANES; i++) begin
          a = av[i];
          b = bv[i];
          en = 1;
          @(negedge clk);
        end
        en = 0;
        total = total + 1;
        if (result !== $signed(expected)) begin
          bad = bad + 1;
          $display("MISMATCH vector=%0d acc=%0d rtl=%0d ref=%0d", total, acc, result,
                   $signed(expected));
        end
      end
    end
    $display("RESULT total=%0d mismatches=%0d", total, bad);
    $finish;
  end
endmodule
