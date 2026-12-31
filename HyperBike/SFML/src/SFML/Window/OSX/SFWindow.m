
#import <Cocoa/Cocoa.h>


@implementation NSWindow (SFML)

// By default this method return NO if there is no title bar or no resizebar.
// In order to grab event we redefine this method to return YES.
-(BOOL)canBecomeKeyWindow {
	return YES;
}

@end
