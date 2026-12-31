from PIL import Image
import math,os

outputImage = Image.new("RGBA",(1024,1024),(0,0,0,0))
curPosR = 0
curPosC = 0

for x in xrange(0,100000):
    filename =  ('explosion_MAIN_TWO_NO_FRAGMENTS/explosion_MAIN_TWO_NO_FRAGMENTS_animation_%04d.png' % x)
    if os.path.isfile(filename)==False:
        break
    inputImage = Image.open(filename)
    if inputImage is None:
        break
    print 'Loading image...'
    inputImage = inputImage.resize((128,128))

    for r in xrange(0,128):
        for c in xrange(0,128):
            outputImage.putpixel(
			    (curPosC+c,curPosR+r),
			    inputImage.getpixel((c,r))
			    )
    curPosC += 128
    if curPosC>=1024:
        curPosC = 0
	curPosR += 128

outputImage.save("Animation.png")

