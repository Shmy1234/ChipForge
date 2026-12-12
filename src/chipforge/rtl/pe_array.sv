module pe_array #(
    parameter int ROWS = 4,
    parameter int COLS = 4
) (
    input  logic                       clk,
    input  logic                       clear,
    input  logic                       en,
    input  logic [ROWS*8-1:0]          a_in,
    input  logic [COLS*8-1:0]          b_in,
    output logic [ROWS*COLS*32-1:0]    acc
);
  logic [ROWS*COLS*8-1:0] a_reg;
  logic [ROWS*COLS*8-1:0] b_reg;

  for (genvar i = 0; i < ROWS; i++) begin : g_row
    for (genvar j = 0; j < COLS; j++) begin : g_col
      localparam int P = i * COLS + j;
      wire signed [7:0] a_next = (j == 0) ? a_in[i*8 +: 8] : a_reg[(P-1)*8 +: 8];
      wire signed [7:0] b_next = (i == 0) ? b_in[j*8 +: 8] : b_reg[(P-COLS)*8 +: 8];
      wire signed [15:0] product = a_next * b_next;
      always_ff @(posedge clk) begin
        if (clear) begin
          a_reg[P*8 +: 8] <= 8'd0;
          b_reg[P*8 +: 8] <= 8'd0;
          acc[P*32 +: 32] <= 32'd0;
        end else if (en) begin
          a_reg[P*8 +: 8] <= a_next;
          b_reg[P*8 +: 8] <= b_next;
          acc[P*32 +: 32] <= acc[P*32 +: 32] + {{16{product[15]}}, product};
        end
      end
    end
  end
endmodule
