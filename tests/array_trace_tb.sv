module array_trace_tb #(
    parameter int ROWS = 4,
    parameter int COLS = 4
);
  logic clk, clear, en;
  logic [ROWS*8-1:0] a_in;
  logic [COLS*8-1:0] b_in;
  logic [ROWS*COLS*32-1:0] acc;
  integer fd;
  logic reset_pin, enable_pin;
  logic [ROWS*8-1:0] left;
  logic [COLS*8-1:0] top;

  pe_array #(.ROWS(ROWS), .COLS(COLS)) dut (.*);

  initial begin
    clk = 0;
    fd = $fopen("pins.hex", "r");
    if (fd == 0) $fatal(1, "missing pins");
    while ($fscanf(fd, "%h %h %h %h", reset_pin, enable_pin, left, top) == 4) begin
      {clear, en, a_in, b_in} = {reset_pin, enable_pin, left, top};
      #1 clk = 1;
      #1 clk = 0;
      $display("ACC %h", acc);
    end
    $finish;
  end
endmodule
