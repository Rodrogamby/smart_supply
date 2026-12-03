from machine import Pin
from ST7735 import TFT
from sysfont import sysfont
import time
class LCD:
    def __init__(self, spi, dc, rst, cs):
        self.spi_mode(0, spi)
        self.tft = TFT(spi, dc, rst, cs) # *
        self.tft.rotation(3)
        self.tft.initr()
        self.tft.rgb(True)
        self.tft.fill(TFT.BLACK) 
        self.paint_base()
        self.spi_mode(1)

    def spi_mode(self, mode, spi=None): #0 LCD mode, 1 ADE mode
        p = [[40_000_000, 0], [2_000_000, 1]]
        dummy = bytearray(6)
        if spi is None:
            self.tft.spi.init(baudrate=p[mode][0], polarity=p[mode][1])
            self.tft.spi.write_readinto(dummy, dummy)
        else:
            spi.init(baudrate=p[mode][0], polarity=p[mode][1])
            spi.write_readinto(dummy, dummy)

    def paint_base(self):
        self.spi_mode(0)
        h = sysfont['Height']
        w = sysfont['Width']
        self.tft.fill(TFT.BLACK)
        self.tft.text((0,0), "CH1", TFT.WHITE, sysfont, 2)
        self.tft.text((w*2*14-2,0), "V", TFT.GREEN, sysfont, 2)
        self.tft.text((w*3*9,h*2), "A", TFT.GREEN, sysfont, 3)
        self.tft.text((w*3*9,h*2+h*3), "W", TFT.GREEN, sysfont, 3)
        self.tft.text((0,h*2+h*3*2), "CH2", TFT.WHITE, sysfont, 2)
        self.tft.text((w*2*14-2,h*2+h*3*2), "V", TFT.CYAN, sysfont, 2)
        self.tft.text((w*3*9,h*2*2+h*3*2), "A", TFT.CYAN, sysfont, 3)
        self.tft.text((w*3*9,h*2*2+h*3*3), "W", TFT.CYAN, sysfont, 3)
        self.spi_mode(1)

    def repaint(self, v1=0, i1=0, s1=0, v2=0, i2=0, s2=0):
        #t0 = time.ticks_ms()
        self.spi_mode(0)
        h = sysfont['Height']
        w = sysfont['Width']
        self.tft.fillrect((w*2*4, 0), (w*3*6, h*3*7), TFT.BLACK)
        #CH1
        self.tft.text((w*3*4-2, 0), f"{v1:5.1f}", TFT.GREEN, sysfont, 2) #V
        self.tft.text((w*3*3-w, h*2), f"{i1:5.1f}", TFT.GREEN, sysfont, 3) #A
        self.tft.text((w*3*4-w, h*2+h*3), f"{s1:4.0f}", TFT.GREEN, sysfont, 3) #W
        #CH2
        self.tft.text((w*3*4-2,h*2+h*3*2), f"{v2:5.1f}", TFT.CYAN, sysfont, 2)
        self.tft.text((w*3*3-w, h*2*2+h*3*2), f"{i2:5.1f}", TFT.CYAN, sysfont, 3) #A
        self.tft.text((w*3*4-w, h*2*2+h*3*3), f"{s2:4.0f}", TFT.CYAN, sysfont, 3) #W
        self.spi_mode(1)
        #ms = time.ticks_diff(time.ticks_ms(), t0)
        #print(f'Time taken: {ms}ms')
