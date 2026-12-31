from PIL import Image
import math,os

outputImage = Image.new("RGBA",(1024,1024),(0,0,0,0))
curPosR = 0
curPosC = 0
maxR = 0

inputImages = [
'manometer_1.png',
'manometer_2.png',
'manometer_3.png',
'manometer_4.png',
'manometer_5.png',
'manometer_6.png',
'manometer_boost_1.png',
'manometer_boost_2.png',
'manometer_boost_3.png',
'manometer_boost_4.png',
'manometer_boost_5.png',
'manometer_boost_6.png',		
		]

for filename in inputImages:
    if os.path.isfile(filename)==False:
        break
    inputImage = Image.open(filename)
    if inputImage is None:
        break
    print 'Loading image...'
    if curPosC+inputImage.size[0] >= outputImage.size[0]:
        curPosC = 0
	curPosR += maxR + 10
        maxR = 0
    for r in xrange(0,inputImage.size[1]):
        for c in xrange(0,inputImage.size[0]):
            outputImage.putpixel(
			    (curPosC+c,curPosR+r),
			    inputImage.getpixel((c,r))
			    )
    curPosC += inputImage.size[0] + 10

outputImage.save("Animation.png")

