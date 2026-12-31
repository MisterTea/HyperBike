

#import <Cocoa/Cocoa.h>
#include <SFML/Window/OSX/WindowImplCocoa.hpp>
#include <SFML/Window/VideoMode.hpp>


@interface SFWindowWrapper : NSObject {
	NSWindow* myWindow;
	sf::priv::WindowImplCocoa* myWindowImpl;
}

-(id)initWithWindow:(NSWindow*)window 
	   sfwindowImpl:(sf::priv::WindowImplCocoa*)windowImpl;

-(void)dealloc;

-(CGDirectDisplayID)screenNumber;

-(void)setPositionWithScreenCoord:(NSPoint)point;

-(void)setSize:(NSSize)newSize;

-(float)height;

-(float)screenHeight;

-(NSPoint)convertBaseToScreenWithX:(unsigned int)x Y:(unsigned int)y;

-(void)setTitle:(NSString*)newTitle;

-(void)hide;

-(void)unhide;

-(void)close;

@end
