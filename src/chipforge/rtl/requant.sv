module requant (
    input  logic signed [31:0] acc,
    input  logic        [31:0] multiplier,
    input  logic        [5:0]  shift,
    input  logic               relu,
    output logic signed [7:0]  result
);
  wire signed [65:0] product = $signed({{34{acc[31]}}, acc}) * $signed({34'd0, multiplier});
  wire signed [65:0] rounded = product + (66'sd1 <<< (shift - 6'd1));
  wire signed [65:0] scaled = rounded >>> shift;
  wire signed [7:0] clamped = (scaled > 66'sd127) ? 8'sd127
                            : (scaled < -66'sd128) ? -8'sd128
                            : scaled[7:0];
  assign result = (relu && clamped < 0) ? 8'sd0 : clamped;
endmodule
