module mac_requant (
    input  logic               clk,
    input  logic               clear,
    input  logic               en,
    input  logic signed [7:0]  a,
    input  logic signed [7:0]  b,
    input  logic signed [31:0] bias,
    input  logic        [31:0] multiplier,
    input  logic        [5:0]  shift,
    input  logic               relu,
    output logic signed [31:0] acc,
    output logic signed [7:0]  result
);
  wire signed [15:0] product = a * b;

  always_ff @(posedge clk) begin
    if (clear) acc <= 32'sd0;
    else if (en) acc <= acc + {{16{product[15]}}, product};
  end

  requant epilogue (
      .acc(acc + bias), .multiplier(multiplier), .shift(shift), .relu(relu), .result(result)
  );
endmodule
