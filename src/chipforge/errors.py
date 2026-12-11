class ChipForgeError(Exception):
    pass


class QuantizationError(ChipForgeError):
    pass


class FixtureError(ChipForgeError):
    pass


class CalibrationError(ChipForgeError):
    pass


class ConfigError(ChipForgeError):
    pass
