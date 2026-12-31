
#import <Cocoa/Cocoa.h>
#include <SFML/Window/OSX/WindowImplCocoa.hpp>


@interface SFOpenGLView : NSOpenGLView {
	sf::priv::WindowImplCocoa* myWindowImpl;
	NSTrackingRectTag trackingTag;
}

-(id)initWithFrame:(NSRect)frameRect
	  sfwindowImpl:(sf::priv::WindowImplCocoa*)windowImpl;

-(float)height;

@end
