module requant_tb;
  logic signed [31:0] acc;
  logic [31:0] multiplier;
  logic [5:0] shift;
  logic relu;
  logic signed [7:0] result;
  logic [7:0] expected;
  integer fd, n, total, bad;
  string path;

  requant dut (.acc(acc), .multiplier(multiplier), .shift(shift), .relu(relu), .result(result));

  initial begin
    if (!$value$plusargs("vectors=%s", path)) $fatal(1, "missing +vectors");
    fd = $fopen(path, "r");
    if (fd == 0) $fatal(1, "cannot open vectors");
    total = 0;
    bad = 0;
    while (!$feof(fd)) begin
      n = $fscanf(fd, "%h %h %h %h %h\n", acc, multiplier, shift, relu, expected);
      if (n == 5) begin
        #1;
        total = total + 1;
        if (result !== $signed(expected)) begin
          bad = bad + 1;
          $display("MISMATCH acc=%0d mult=%0d shift=%0d relu=%0d rtl=%0d ref=%0d",
                   acc, multiplier, shift, relu, result, $signed(expected));
        end
      end
    end
    $display("RESULT total=%0d mismatches=%0d", total, bad);
    $finish;
  end
endmodule
