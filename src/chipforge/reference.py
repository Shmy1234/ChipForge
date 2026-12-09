from chipforge.model import Layer, Matrix, Model, check_int8, check_rectangular
from chipforge.quant import requantize


def matmul_int32(a: Matrix, b: Matrix) -> Matrix:
    columns = list(zip(*b, strict=True))
    return tuple(
        tuple(sum(x * y for x, y in zip(row, col, strict=True)) for col in columns) for row in a
    )


def epilogue(layer: Layer, acc: Matrix) -> Matrix:
    return tuple(
        tuple(
            requantize(value + layer.bias[j], layer.multiplier, layer.shift, layer.relu)
            for j, value in enumerate(row)
        )
        for row in acc
    )


def dense_forward(layer: Layer, inputs: Matrix) -> Matrix:
    check_rectangular(inputs, layer.in_dim)
    check_int8(inputs)
    return epilogue(layer, matmul_int32(inputs, layer.weights))


def mlp_forward(model: Model, inputs: Matrix) -> Matrix:
    activations = inputs
    for layer in model.layers:
        activations = dense_forward(layer, activations)
    return activations
